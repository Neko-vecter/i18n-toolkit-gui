import { useEffect, useMemo, useRef, useState } from "react";
import type { AppSettings } from "../../../components/setting";
import type { ApiConfig, DocFile, LoadedDocument, ProjectState, RebuildResult, TranslationBlock } from "../../../shared/types";
import { findTranslationBlockByKey } from "../../../shared/translation";
import { hasMatchingLineCount } from "../../utils/documentText";
import { emptyStatus } from "./constants";
import type { DocumentView, StatusState } from "./types";

const defaultSettings: AppSettings = {
    themeMode: "system",
    editorFontSize: 13,
    editorLineHeight: 21,
    tabSize: 4,
    wordWrap: true,
    syncScroll: true,
    minimap: false,
    enableAiTranslation: true,
    qwenApiKey: "",
    qwenBaseUrl: "",
    qwenModel: "",
};

function loadSettings(): AppSettings {
    try {
        const stored = JSON.parse(
            localStorage.getItem("i18n-toolkit-settings") ?? "{}",
        );
        return { ...defaultSettings, ...stored };
    } catch {
        return defaultSettings;
    }
}

export function useWorkspaceController() {
    const formatTranslationRef = useRef<(() => void) | null>(null);
    const [project, setProject] = useState<ProjectState | null>(null);
    const [language, setLanguage] = useState("");
    const [referenceLanguage, setReferenceLanguage] = useState("");
    const [referenceDocument, setReferenceDocument] =
        useState<LoadedDocument | null>(null);
    const [selectedFile, setSelectedFile] = useState<DocFile | null>(null);
    const [document, setDocument] = useState<LoadedDocument | null>(null);
    const [blocks, setBlocks] = useState<TranslationBlock[]>([]);
    const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
    const [blockInputValue, setBlockInputValue] = useState("");
    const [documentView, setDocumentView] = useState<DocumentView>("list");
    const [dirty, setDirty] = useState(false);
    const [filter, setFilter] = useState("");
    const [recentProjects, setRecentProjects] = useState<string[]>([]);
    const [status, setStatus] = useState<StatusState>(emptyStatus);
    const [lastLog, setLastLog] = useState("");
    const [showLog, setShowLog] = useState(false);
    const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
    const [controlPanelOpen, setControlPanelOpen] = useState(false);
    const shortcutBusy = useRef(false);
    const saveInFlight = useRef(false);
    const [systemTheme, setSystemTheme] = useState<"light" | "dark">(() =>
        window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light",
    );
    const platform = window.i18nToolkit.platform;

    const filteredDocs = useMemo(() => {
        const needle = filter.trim().toLowerCase();
        if (!project || !needle) {
            return project?.docs ?? [];
        }
        return project.docs.filter((file) =>
            file.relativePath.toLowerCase().includes(needle),
        );
    }, [project, filter]);

    const progress = useMemo(() => {
        if (!blocks.length) {
            return 0;
        }
        return Math.round(((currentBlockIndex + 1) / blocks.length) * 100);
    }, [blocks.length, currentBlockIndex]);

    const currentBlock = blocks[currentBlockIndex];
    const blockPosition = blocks.length
        ? `${currentBlockIndex + 1} / ${blocks.length}`
        : "0 / 0";
    const canGoPrevious = currentBlockIndex > 0;
    const canGoNext = currentBlockIndex < blocks.length - 1;
    const colorTheme =
        settings.themeMode === "system" ? systemTheme : settings.themeMode;
    const isSeparatedToml = project?.mode === "separated-toml";
    const referenceLanguages = useMemo(
        () =>
            project?.languages.filter((candidate) => candidate !== language) ?? [],
        [project, language],
    );
    const referenceBlock =
        currentBlock && referenceLanguage && referenceDocument?.tomlExists
            ? findTranslationBlockByKey(
                  referenceDocument.blocks,
                  currentBlock.key,
              )
            : undefined;
    const displayedOrigin =
        referenceBlock?.translate ?? currentBlock?.origin ?? "";

    async function commitBlockInput(value: string) {
        if (!blocks.length) {
            return;
        }

        const parsedPosition = Number.parseInt(value.trim(), 10);
        const nextPosition = Number.isFinite(parsedPosition)
            ? Math.min(blocks.length, Math.max(1, parsedPosition))
            : 1;

        const nextIndex = nextPosition - 1;
        if (nextIndex !== currentBlockIndex && dirty && !(await save())) {
            return;
        }
        setCurrentBlockIndex(nextIndex);
        setBlockInputValue(String(nextPosition));
        setDocumentView("detail");
    }

    function openBlock(index: number) {
        setCurrentBlockIndex(Math.min(blocks.length - 1, Math.max(0, index)));
        setDocumentView("detail");
    }

    function openBlockByKey(key: string) {
        const normalizedKey = key.trim().toLowerCase();
        const index = blocks.findIndex(
            (block) => block.key.trim().toLowerCase() === normalizedKey,
        );
        if (index !== -1) {
            openBlock(index);
        }
    }

    function updateSettings(nextSettings: AppSettings) {
        setSettings(nextSettings);
        localStorage.setItem(
            "i18n-toolkit-settings",
            JSON.stringify(nextSettings),
        );
    }

    function clearDocumentState() {
        setSelectedFile(null);
        setDocument(null);
        setReferenceDocument(null);
        setBlocks([]);
        setCurrentBlockIndex(0);
        setDocumentView("list");
        setDirty(false);
    }

    function applyProject(next: ProjectState) {
        setProject(next);
        setLanguage(next.languages[0] ?? "en");
        setReferenceLanguage("");
        setReferenceDocument(null);
        clearDocumentState();
        setLastLog("");
        setShowLog(false);
        setRecentProjects((projects) => [next.rootPath, ...projects.filter((path) => path !== next.rootPath)].slice(0, 10));
    }

    async function chooseProject() {
        if (dirty && !(await save())) {
            return;
        }
        setStatus({ kind: "loading", message: "Opening project" });
        try {
            const next =
                (await window.i18nToolkit.chooseProject()) as ProjectState | null;
            if (!next) {
                setStatus(emptyStatus);
                return;
            }
            applyProject(next);
            setStatus({ kind: "success", message: "Project loaded" });
        } catch (error) {
            setStatus({
                kind: "error",
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }

    async function openRecentProject(projectPath: string) {
        setStatus({ kind: "loading", message: "Opening recent project" });
        try {
            const next = (await window.i18nToolkit.openProject(
                projectPath,
            )) as ProjectState;
            applyProject(next);
            setStatus({ kind: "success", message: "Project loaded" });
        } catch (error) {
            setStatus({
                kind: "error",
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }

    async function closeProject() {
        if (dirty && !(await save())) {
            return;
        }
        if ("closeProject" in window.i18nToolkit) {
            void window.i18nToolkit.closeProject();
        }
        setProject(null);
        clearDocumentState();
        setFilter("");
        setStatus(emptyStatus);
        setLastLog("");
        setShowLog(false);
        setControlPanelOpen(false);
    }

    async function loadSelected(file: DocFile, lang = language) {
        if (!project || !lang) {
            return;
        }
        setSelectedFile(file);
        setReferenceDocument(null);
        setStatus({ kind: "loading", message: "Loading document" });
        try {
            const loaded = (await window.i18nToolkit.loadDocument(
                project.rootPath,
                project.mode,
                lang,
                file.relativePath,
            )) as LoadedDocument;
            setDocument(loaded);
            setBlocks(loaded.blocks);
            setCurrentBlockIndex(0);
            setDocumentView("list");
            setDirty(false);
            setStatus({
                kind: loaded.tomlExists ? "success" : "error",
                message: loaded.tomlExists
                    ? "Document loaded"
                    : project.mode === "separated-toml"
                      ? "TOML missing."
                      : "TOML missing. Run rebuild.",
            });
        } catch (error) {
            setStatus({
                kind: "error",
                message: error instanceof Error ? error.message : String(error),
            });
        }
    }

    async function selectFile(file: DocFile) {
        if (file.relativePath === selectedFile?.relativePath) {
            return;
        }
        if (dirty && !(await save())) {
            return;
        }
        await loadSelected(file);
    }

    async function switchLanguage(nextLanguage: string) {
        if (nextLanguage === language) {
            return;
        }
        if (dirty && !(await save())) {
            return;
        }
        setLanguage(nextLanguage);
    }

    async function save(advanceAfterSave = false) {
        if (
            !project ||
            !selectedFile ||
            !document ||
            saveInFlight.current ||
            status.kind === "saving" ||
            status.kind === "rebuilding"
        ) {
            return false;
        }
        const activeBlock = blocks[currentBlockIndex];
        if (!activeBlock) {
            return false;
        }
        if (!hasMatchingLineCount(activeBlock.origin, activeBlock.translate)) {
            setStatus({
                kind: "error",
                message: `Block ${currentBlockIndex + 1}: translation line count must match the original before saving.`,
            });
            return false;
        }
        saveInFlight.current = true;
        setStatus({ kind: "saving", message: "Saving translations" });
        try {
            const saved = (await window.i18nToolkit.saveTranslations({
                projectRoot: project.rootPath,
                mode: project.mode,
                language,
                relativePath: selectedFile.relativePath,
                blockIndex: currentBlockIndex,
                key: activeBlock.key,
                expectedTranslate: document.blocks[currentBlockIndex]?.translate ?? "",
                translate: activeBlock.translate,
            })) as LoadedDocument;
            setDocument(saved);
            setBlocks(saved.blocks);
            setDirty(false);
            if (
                advanceAfterSave &&
                currentBlockIndex < saved.blocks.length - 1
            ) {
                setCurrentBlockIndex((index) => index + 1);
            }
            setStatus({ kind: "success", message: "Saved" });
            return true;
        } catch (error) {
            setStatus({
                kind: "error",
                message: error instanceof Error ? error.message : String(error),
            });
            return false;
        } finally {
            saveInFlight.current = false;
        }
    }

    async function moveToAdjacentBlock(direction: -1 | 1) {
        const nextIndex = currentBlockIndex + direction;
        if (
            !selectedFile ||
            documentView !== "detail" ||
            nextIndex < 0 ||
            nextIndex >= blocks.length ||
            status.kind === "saving" ||
            status.kind === "rebuilding"
        ) {
            return;
        }

        if (dirty && !(await save())) {
            return;
        }
        setCurrentBlockIndex(nextIndex);
    }

    async function rebuild() {
        if (!project || !selectedFile || project.mode === "separated-toml") {
            return;
        }
        if (dirty && !(await save())) {
            return;
        }
        const mismatchedBlockIndex = blocks.findIndex(
            (block) => !hasMatchingLineCount(block.origin, block.translate),
        );
        if (mismatchedBlockIndex !== -1) {
            setCurrentBlockIndex(mismatchedBlockIndex);
            setDocumentView("detail");
            setStatus({
                kind: "error",
                message: `Block ${mismatchedBlockIndex + 1}: translation line count must match the original before rebuilding.`,
            });
            return;
        }
        setStatus({ kind: "rebuilding", message: "Rebuilding current file" });
        setLastLog("");
        setShowLog(false);
        try {
            const result = (await window.i18nToolkit.rebuildDocument({
                projectRoot: project.rootPath,
                mode: project.mode,
                language,
                relativePath: selectedFile.relativePath,
                enableAiTranslation: settings.enableAiTranslation,
                qwenApiKey: settings.qwenApiKey,
                qwenBaseUrl: settings.qwenBaseUrl,
                qwenModel: settings.qwenModel,
            })) as RebuildResult;
            setLastLog(result.output || "");
            if (!result.ok) {
                setShowLog(true);
                setStatus({
                    kind: "error",
                    message: "Rebuild failed. Open the log for full output.",
                });
                return;
            }
            await loadSelected(selectedFile);
            setStatus({ kind: "success", message: "Rebuilt" });
        } catch (error) {
            const message =
                error instanceof Error ? error.message : String(error);
            setLastLog(message);
            setShowLog(true);
            setStatus({
                kind: "error",
                message: "Rebuild failed. Open the log for full output.",
            });
        }
    }

    useEffect(() => {
        setBlockInputValue(blocks.length ? String(currentBlockIndex + 1) : "");
    }, [blocks.length, currentBlockIndex]);

    useEffect(() => {
        if ("getApiConfig" in window.i18nToolkit) {
            window.i18nToolkit
                .getApiConfig()
                .then((apiConfig: ApiConfig) => {
                    setSettings((current) => {
                        const next = {
                            ...current,
                            qwenApiKey: current.qwenApiKey || apiConfig.qwenApiKey,
                            qwenBaseUrl: current.qwenBaseUrl || apiConfig.qwenBaseUrl,
                            qwenModel: current.qwenModel || apiConfig.qwenModel,
                        };
                        localStorage.setItem(
                            "i18n-toolkit-settings",
                            JSON.stringify(next),
                        );
                        return next;
                    });
                })
                .catch(() => undefined);
        }

        const getRecentProjectPaths = "getRecentProjectPaths" in window.i18nToolkit
            ? window.i18nToolkit.getRecentProjectPaths
            : null;
        if (getRecentProjectPaths) {
            getRecentProjectPaths()
                .then((paths: string[]) => setRecentProjects(paths))
                .catch(() => setRecentProjects([]));
        } else {
            window.i18nToolkit
                .getLastProjectPath()
                .then((path: string | null) => setRecentProjects(path ? [path] : []))
                .catch(() => setRecentProjects([]));
        }

        window.i18nToolkit
            .getInitialProject()
            .then((initial: ProjectState | null) => {
                if (!initial) {
                    return;
                }
                applyProject(initial);
            })
            .catch((error: unknown) => {
                setStatus({
                    kind: "error",
                    message:
                        error instanceof Error ? error.message : String(error),
                });
            });

        return window.i18nToolkit.onOpenProjectRequest(() => {
            void chooseProject();
        });
    }, []);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((!event.ctrlKey && !event.metaKey) || event.altKey) {
                return;
            }

            const key = event.key.toLowerCase();
            if (key !== "s" && key !== "n" && key !== "b") {
                return;
            }
            event.preventDefault();
            if (shortcutBusy.current) {
                return;
            }

            shortcutBusy.current = true;
            const action =
                key === "s"
                    ? save()
                    : moveToAdjacentBlock(key === "n" ? 1 : -1);
            void action.finally(() => {
                shortcutBusy.current = false;
            });
        };

        window.addEventListener("keydown", handleKeyDown, true);
        return () => window.removeEventListener("keydown", handleKeyDown, true);
    }, [
        blocks,
        currentBlockIndex,
        dirty,
        document,
        documentView,
        language,
        project,
        selectedFile,
        status.kind,
    ]);

    useEffect(() => {
        return window.i18nToolkit.onOpenConfigRequest(() => {
            setControlPanelOpen(true);
        });
    }, []);

    useEffect(() => {
        globalThis.document.documentElement.dataset.theme = colorTheme;
    }, [colorTheme]);

    useEffect(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        const handleMedia = () =>
            setSystemTheme(media.matches ? "dark" : "light");
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key === ",") {
                event.preventDefault();
                setControlPanelOpen((open) => !open);
            }
            if (event.key === "Escape") {
                setControlPanelOpen(false);
            }
        };

        media.addEventListener("change", handleMedia);
        window.addEventListener("keydown", handleKeyDown);

        return () => {
            media.removeEventListener("change", handleMedia);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    useEffect(() => {
        if (!project || !language) {
            return;
        }

        if (project.mode === "separated-toml") {
            const previousPath = selectedFile?.relativePath;
            window.i18nToolkit
                .scanFiles(project.rootPath, project.mode, language)
                .then((files: DocFile[]) => {
                    setProject((current) =>
                        current ? { ...current, docs: files } : current,
                    );
                    const nextSelected = previousPath
                        ? files.find(
                              (file) => file.relativePath === previousPath,
                          )
                        : null;
                    if (nextSelected) {
                        void loadSelected(nextSelected, language);
                    } else {
                        clearDocumentState();
                        setStatus({
                            kind: "success",
                            message: "Language loaded",
                        });
                    }
                })
                .catch((error: unknown) => {
                    clearDocumentState();
                    setStatus({
                        kind: "error",
                        message:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    });
                });
            return;
        }

        if (selectedFile) {
            void loadSelected(selectedFile, language);
        }
    }, [language]);

    useEffect(() => {
        if (!referenceLanguage || referenceLanguages.includes(referenceLanguage)) {
            return;
        }

        setReferenceLanguage("");
        setReferenceDocument(null);
    }, [referenceLanguage, referenceLanguages]);

    useEffect(() => {
        if (!project || !selectedFile || !referenceLanguage) {
            setReferenceDocument(null);
            return;
        }

        let cancelled = false;
        setReferenceDocument(null);
        window.i18nToolkit
            .loadDocument(
                project.rootPath,
                project.mode,
                referenceLanguage,
                selectedFile.relativePath,
            )
            .then((loaded: LoadedDocument) => {
                if (!cancelled) {
                    setReferenceDocument(loaded);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setReferenceDocument(null);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [project, referenceLanguage, selectedFile]);
    return {
        formatTranslationRef,
        project,
        language,
        referenceLanguage,
        setReferenceLanguage,
        selectedFile,
        document,
        blocks,
        setBlocks,
        currentBlockIndex,
        setCurrentBlockIndex,
        blockInputValue,
        setBlockInputValue,
        documentView,
        setDocumentView,
        dirty,
        setDirty,
        filter,
        setFilter,
        recentProjects,
        status,
        lastLog,
        showLog,
        setShowLog,
        settings,
        controlPanelOpen,
        setControlPanelOpen,
        platform,
        filteredDocs,
        progress,
        currentBlock,
        blockPosition,
        canGoPrevious,
        canGoNext,
        colorTheme,
        isSeparatedToml,
        referenceLanguages,
        displayedOrigin,
        commitBlockInput,
        openBlock,
        openBlockByKey,
        updateSettings,
        chooseProject,
        openRecentProject,
        closeProject,
        selectFile,
        switchLanguage,
        save,
        moveToAdjacentBlock,
        rebuild,
    };
}

export type WorkspaceController = ReturnType<typeof useWorkspaceController>;
