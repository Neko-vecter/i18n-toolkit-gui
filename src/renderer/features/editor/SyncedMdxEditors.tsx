import React, { useEffect, useRef } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import type { TranslationBlock } from "../../../shared/types";
import type { AppSettings } from "../../../components/setting";
import { normalizeTomlText } from "../../utils/documentText";
import { editorOptions } from "./editorOptions";
import { configureMonacoMdx, formatMarkdownTables } from "./mdxLanguage";

interface SyncedMdxEditorsProps {
    origin: string;
    translate: string;
    blocks: TranslationBlock[];
    onChange: (value: string) => void;
    onOpenBlockByKey: (key: string) => void;
    disabled?: boolean;
    settings: AppSettings;
    colorTheme: "light" | "dark";
    formatActionRef: React.MutableRefObject<(() => void) | null>;
}

interface MonacoEditorPaneProps
    extends Pick<SyncedMdxEditorsProps, "settings" | "colorTheme"> {
    path: string;
    value: string;
    onMount: OnMount;
    origin?: boolean;
    readOnly?: boolean;
    domReadOnly?: boolean;
    onChange?: (value: string) => void;
}

function MonacoEditorPane({
    path,
    value,
    onMount,
    origin = false,
    readOnly,
    domReadOnly,
    onChange,
    settings,
    colorTheme,
}: MonacoEditorPaneProps) {
    return (
        <div className={`monaco-cell${origin ? " origin-cell" : ""}`}>
            <Editor
                height="100%"
                beforeMount={configureMonacoMdx}
                defaultLanguage="mdx"
                theme={colorTheme === "dark" ? "i18n-mdx-dark" : "i18n-mdx"}
                path={path}
                value={value}
                options={{
                    ...editorOptions(settings),
                    readOnly,
                    ...(domReadOnly ? { domReadOnly: true } : {}),
                }}
                onMount={onMount}
                onChange={
                    onChange
                        ? (nextValue) => onChange(nextValue ?? "")
                        : undefined
                }
            />
        </div>
    );
}

export function SyncedMdxEditors({
    origin,
    translate,
    blocks,
    onChange,
    onOpenBlockByKey,
    disabled,
    settings,
    colorTheme,
    formatActionRef,
}: SyncedMdxEditorsProps) {
    const originEditor = useRef<Monaco.editor.IStandaloneCodeEditor | null>(
        null,
    );
    const translateEditor = useRef<Monaco.editor.IStandaloneCodeEditor | null>(
        null,
    );
    const originCursorLineDecorations = useRef<string[]>([]);
    const originAlignmentZones = useRef<string[]>([]);
    const translateAlignmentZones = useRef<string[]>([]);
    const alignmentFrame = useRef<number | null>(null);
    const alignmentUpdating = useRef(false);
    const settingsRef = useRef(settings);
    const blocksRef = useRef(blocks);
    const onOpenBlockByKeyRef = useRef(onOpenBlockByKey);
    const syncing = useRef(false);

    settingsRef.current = settings;
    blocksRef.current = blocks;
    onOpenBlockByKeyRef.current = onOpenBlockByKey;

    const addBlockReferenceClickHandler = (
        editor: Monaco.editor.IStandaloneCodeEditor,
        monacoInstance: typeof Monaco,
    ) => {
        let hoveredPosition: { lineNumber: number; column: number } | null =
            null;
        let underlineDecorations: string[] = [];
        let underlineSignature = "";

        const referenceAtPosition = (
            position: { lineNumber: number; column: number } | null,
        ) => {
            const model = editor.getModel();
            if (!model || !position) {
                return null;
            }

            const lineNumber = position.lineNumber;
            const offset = position.column - 1;
            const line = model.getLineContent(lineNumber);
            for (const match of line.matchAll(/\{\{([^{}\r\n]+)\}\}/gu)) {
                const start = match.index ?? -1;
                if (offset < start || offset >= start + match[0].length) {
                    continue;
                }

                const key = match[1]?.trim();
                if (!key) {
                    return null;
                }

                return {
                    key,
                    range: new monacoInstance.Range(
                        lineNumber,
                        start + 1,
                        lineNumber,
                        start + match[0].length + 1,
                    ),
                };
            }

            return null;
        };

        const updateUnderline = (active: boolean) => {
            const reference = active
                ? referenceAtPosition(hoveredPosition)
                : null;
            const signature = reference
                ? `${reference.range.startLineNumber}:${reference.range.startColumn}:${reference.range.endColumn}`
                : "";
            if (signature === underlineSignature) {
                return;
            }

            underlineSignature = signature;
            underlineDecorations = editor.deltaDecorations(
                underlineDecorations,
                reference
                    ? [
                          {
                              range: reference.range,
                              options: {
                                  inlineClassName:
                                      "block-reference-link-active",
                              },
                          },
                      ]
                    : [],
            );
        };

        const handleMouseMove = ({
            event,
            target,
        }: Monaco.editor.IEditorMouseEvent) => {
            hoveredPosition =
                target.type ===
                monacoInstance.editor.MouseTargetType.CONTENT_TEXT
                    ? target.position
                    : null;
            updateUnderline(event.ctrlKey || event.metaKey);
        };
        const handleMouseLeave = () => {
            hoveredPosition = null;
            updateUnderline(false);
        };
        const handleModifierChange = (event: KeyboardEvent) => {
            updateUnderline(event.ctrlKey || event.metaKey);
        };
        const handleWindowBlur = () => updateUnderline(false);

        editor.onMouseMove(handleMouseMove);
        editor.onMouseLeave(handleMouseLeave);
        window.addEventListener("keydown", handleModifierChange, true);
        window.addEventListener("keyup", handleModifierChange, true);
        window.addEventListener("blur", handleWindowBlur);

        editor.onMouseDown(({ event, target }) => {
            if (
                !event.leftButton ||
                (!event.ctrlKey && !event.metaKey) ||
                target.type !==
                    monacoInstance.editor.MouseTargetType.CONTENT_TEXT
            ) {
                return;
            }

            const reference = referenceAtPosition(target.position);
            if (!reference) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
            onOpenBlockByKeyRef.current(reference.key);
        });

        editor.onDidDispose(() => {
            window.removeEventListener("keydown", handleModifierChange, true);
            window.removeEventListener("keyup", handleModifierChange, true);
            window.removeEventListener("blur", handleWindowBlur);
        });
    };

    const clearAlignmentZones = (
        editor: Monaco.editor.IStandaloneCodeEditor | null,
        zones: React.MutableRefObject<string[]>,
    ) => {
        if (!editor || zones.current.length === 0) {
            return;
        }

        editor.changeViewZones((accessor) => {
            zones.current.forEach((zoneId) => accessor.removeZone(zoneId));
        });
        zones.current = [];
    };

    const alignWrappedLines = () => {
        const source = originEditor.current;
        const target = translateEditor.current;
        if (!source || !target) {
            return;
        }

        alignmentUpdating.current = true;
        clearAlignmentZones(source, originAlignmentZones);
        clearAlignmentZones(target, translateAlignmentZones);

        window.requestAnimationFrame(() => {
            const sourceModel = source.getModel();
            const targetModel = target.getModel();
            if (!sourceModel || !targetModel || !settingsRef.current.wordWrap) {
                alignmentUpdating.current = false;
                return;
            }

            const sharedLineCount = Math.min(
                sourceModel.getLineCount(),
                targetModel.getLineCount(),
            );
            const sourceZones: Array<{ lineNumber: number; height: number }> =
                [];
            const targetZones: Array<{ lineNumber: number; height: number }> =
                [];

            for (
                let lineNumber = 1;
                lineNumber < sharedLineCount;
                lineNumber += 1
            ) {
                const sourceHeight =
                    source.getTopForLineNumber(lineNumber + 1) -
                    source.getTopForLineNumber(lineNumber);
                const targetHeight =
                    target.getTopForLineNumber(lineNumber + 1) -
                    target.getTopForLineNumber(lineNumber);
                const heightDifference = sourceHeight - targetHeight;

                if (heightDifference > 0) {
                    targetZones.push({ lineNumber, height: heightDifference });
                } else if (heightDifference < 0) {
                    sourceZones.push({ lineNumber, height: -heightDifference });
                }
            }

            const addAlignmentZones = (
                editor: Monaco.editor.IStandaloneCodeEditor,
                zones: React.MutableRefObject<string[]>,
                additions: Array<{ lineNumber: number; height: number }>,
            ) => {
                editor.changeViewZones((accessor) => {
                    zones.current = additions.map(({ lineNumber, height }) => {
                        const spacer = document.createElement("div");
                        spacer.className = "line-alignment-spacer";
                        return accessor.addZone({
                            afterLineNumber: lineNumber,
                            heightInPx: height,
                            domNode: spacer,
                            suppressMouseDown: true,
                        });
                    });
                });
            };

            addAlignmentZones(source, originAlignmentZones, sourceZones);
            addAlignmentZones(target, translateAlignmentZones, targetZones);
            window.requestAnimationFrame(() => {
                alignmentUpdating.current = false;
            });
        });
    };

    const scheduleLineAlignment = () => {
        if (alignmentUpdating.current) {
            return;
        }
        if (alignmentFrame.current !== null) {
            window.cancelAnimationFrame(alignmentFrame.current);
        }
        alignmentFrame.current = window.requestAnimationFrame(() => {
            alignmentFrame.current = null;
            alignWrappedLines();
        });
    };

    useEffect(() => {
        scheduleLineAlignment();
    }, [
        origin,
        translate,
        settings.wordWrap,
        settings.editorFontSize,
        settings.editorLineHeight,
    ]);

    useEffect(() => {
        return () => {
            if (alignmentFrame.current !== null) {
                window.cancelAnimationFrame(alignmentFrame.current);
            }
        };
    }, []);

    const syncScroll = (
        source: Monaco.editor.IStandaloneCodeEditor,
        target: Monaco.editor.IStandaloneCodeEditor | null,
    ) => {
        if (!settings.syncScroll || !target || syncing.current) {
            return;
        }

        syncing.current = true;
        target.setScrollTop(source.getScrollTop());
        window.setTimeout(() => {
            syncing.current = false;
        }, 0);
    };

    const mountOrigin: OnMount = (editor, monacoInstance) => {
        originEditor.current = editor;
        const colorizeHoverText = async (value: string) => {
            const escapeHtml = (text: string) =>
                text
                    .replace(/&/gu, "&amp;")
                    .replace(/</gu, "&lt;")
                    .replace(/>/gu, "&gt;")
                    .replace(/"/gu, "&quot;")
                    .replace(/'/gu, "&#39;");
            const maxHtmlLength = 32_000;
            let sourceLength = Math.min(value.length, 5_000);
            let colorized = "";
            try {
                while (true) {
                    colorized = await monacoInstance.editor.colorize(
                        value.slice(0, sourceLength),
                        "mdx",
                        { tabSize: settingsRef.current.tabSize },
                    );
                    if (
                        colorized.length <= maxHtmlLength ||
                        sourceLength <= 256
                    ) {
                        break;
                    }
                    sourceLength = Math.max(
                        256,
                        Math.floor(sourceLength * 0.7),
                    );
                }
            } catch {
                return {
                    html: escapeHtml(value.slice(0, sourceLength)).replace(
                        /\r\n?|\n/gu,
                        "<br/>",
                    ),
                    truncated: sourceLength < value.length,
                };
            }

            const colorizerHost = document.createElement("div");
            colorizerHost.className =
                editor.getDomNode()?.className ?? "monaco-editor";
            colorizerHost.setAttribute("aria-hidden", "true");
            Object.assign(colorizerHost.style, {
                position: "fixed",
                left: "-10000px",
                top: "0",
                width: "1px",
                height: "1px",
                visibility: "hidden",
                pointerEvents: "none",
            });
            colorizerHost.innerHTML = colorized;
            document.body.appendChild(colorizerHost);

            const colorAsHex = (color: string) => {
                const channels = color.match(/[\d.]+/gu)?.slice(0, 3);
                if (!channels || channels.length !== 3) {
                    return undefined;
                }
                return `#${channels
                    .map((channel) =>
                        Math.round(Number(channel))
                            .toString(16)
                            .padStart(2, "0"),
                    )
                    .join("")}`;
            };
            const serializeNode = (node: Node): string => {
                if (node.nodeType === Node.TEXT_NODE) {
                    return escapeHtml(node.textContent ?? "");
                }
                if (!(node instanceof HTMLElement)) {
                    return "";
                }
                if (node.tagName === "BR") {
                    return "<br/>";
                }

                let content = Array.from(node.childNodes)
                    .map(serializeNode)
                    .join("");
                const classes = node.classList;
                if (Array.from(classes).some((name) => /^mtk\d+$/u.test(name))) {
                    const color = colorAsHex(getComputedStyle(node).color);
                    if (color) {
                        content = `<span style="color:${color};">${content}</span>`;
                    }
                }
                if (classes.contains("mtkb")) content = `<b>${content}</b>`;
                if (classes.contains("mtki")) content = `<i>${content}</i>`;
                if (classes.contains("mtku")) content = `<u>${content}</u>`;
                if (classes.contains("mtks")) content = `<s>${content}</s>`;
                return content;
            };

            try {
                return {
                    html: Array.from(colorizerHost.childNodes)
                        .map(serializeNode)
                        .join(""),
                    truncated: sourceLength < value.length,
                };
            } finally {
                colorizerHost.remove();
            }
        };
        const hoverProvider = monacoInstance.languages.registerHoverProvider(
            "mdx",
            {
                async provideHover(
                    model: Monaco.editor.ITextModel,
                    position: Monaco.Position,
                ) {
                    const line = model.getLineContent(position.lineNumber);
                    const offset = position.column - 1;
                    for (const match of line.matchAll(
                        /\{\{([^{}\r\n]+)\}\}/gu,
                    )) {
                        const start = match.index ?? -1;
                        if (
                            offset < start ||
                            offset >= start + match[0].length
                        ) {
                            continue;
                        }

                        const key = match[1]?.trim();
                        if (!key) {
                            return null;
                        }

                        const referencedBlock = blocksRef.current.find(
                            (block) =>
                                block.key.trim().toLowerCase() ===
                                key.toLowerCase(),
                        );
                        const normalizeHoverText = (value: string) =>
                            normalizeTomlText(value)
                                .replace(/\r\n?/gu, "\n")
                                .replace(/\s+$/u, "");
                        const origin = referencedBlock
                            ? normalizeHoverText(referencedBlock.origin)
                            : "No block matches this key.";
                        const translation = referencedBlock
                            ? normalizeHoverText(referencedBlock.translate)
                            : "No block matches this key.";
                        const originContent = origin.trim()
                            ? origin
                            : "No original text.";
                        const translationContent = translation.trim()
                            ? translation
                            : referencedBlock
                              ? "Not translated yet."
                              : "No block matches this key.";
                        const [originHtml, translationHtml] =
                            await Promise.all([
                                colorizeHoverText(originContent),
                                colorizeHoverText(translationContent),
                            ]);
                        const originPreviewNote = originHtml.truncated
                            ? "<br/><em>Preview truncated for size.</em>"
                            : "";
                        const translationPreviewNote =
                            translationHtml.truncated
                                ? "<br/><em>Preview truncated for size.</em>"
                                : "";

                        return {
                            range: new monacoInstance.Range(
                                position.lineNumber,
                                start + 1,
                                position.lineNumber,
                                start + match[0].length + 1,
                            ),
                            contents: [
                                {
                                    value: `**Block reference**\n\n\`${key}\`\n\n<table><thead><tr><th>Origin</th><th>Translation</th></tr></thead><tbody><tr><td><pre>${originHtml.html}${originPreviewNote}</pre></td><td><pre>${translationHtml.html}${translationPreviewNote}</pre></td></tr></tbody></table>\n\n*Ctrl/Cmd-click to open this block.*`,
                                    supportHtml: true,
                                },
                            ],
                        };
                    }

                    return null;
                },
            },
        );
        editor.onDidDispose(() => hoverProvider.dispose());
        addBlockReferenceClickHandler(editor, monacoInstance);
        editor.onDidScrollChange((event) => {
            if (event.scrollTopChanged) {
                syncScroll(editor, translateEditor.current);
            }
        });
        editor.onDidChangeModelContent(scheduleLineAlignment);
        editor.onDidLayoutChange(scheduleLineAlignment);
        scheduleLineAlignment();
    };

    const mountTranslate: OnMount = (editor, monacoInstance) => {
        translateEditor.current = editor;
        addBlockReferenceClickHandler(editor, monacoInstance);
        const formatTables = () => {
            const model = editor.getModel();
            if (!model || editor.getOption(monacoInstance.editor.EditorOption.readOnly)) return;
            const formatted = formatMarkdownTables(model.getValue());
            if (formatted !== model.getValue()) {
                editor.executeEdits("format-markdown-tables", [{
                    range: model.getFullModelRange(),
                    text: formatted,
                    forceMoveMarkers: true,
                }]);
            }
        };
        formatActionRef.current = formatTables;
        editor.onDidDispose(() => {
            if (formatActionRef.current === formatTables) {
                formatActionRef.current = null;
            }
        });
        editor.addAction({
            id: "i18n-toolkit.format-markdown-tables",
            label: "Format Markdown tables",
            keybindings: [
                monacoInstance.KeyMod.Shift |
                    monacoInstance.KeyMod.Alt |
                    monacoInstance.KeyCode.KeyF,
            ],
            run: formatTables,
        });
        editor.addAction({
            id: "i18n-toolkit.undo-translation",
            label: "Undo translation edit",
            keybindings: [
                monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyZ,
            ],
            run: () => editor.trigger("keyboard", "undo", null),
        });
        editor.onDidScrollChange((event) => {
            if (event.scrollTopChanged) {
                syncScroll(editor, originEditor.current);
            }
        });
        editor.onDidChangeModelContent(scheduleLineAlignment);
        editor.onDidLayoutChange(scheduleLineAlignment);
        editor.onDidChangeCursorPosition((event) => {
            const target = originEditor.current;
            const model = target?.getModel();
            if (!target || !model) {
                return;
            }

            const lineNumber = Math.min(
                event.position.lineNumber,
                model.getLineCount(),
            );
            target.revealLineInCenterIfOutsideViewport(lineNumber);
            originCursorLineDecorations.current = target.deltaDecorations(
                originCursorLineDecorations.current,
                [
                    {
                        range: new monacoInstance.Range(
                            lineNumber,
                            1,
                            lineNumber,
                            1,
                        ),
                        options: {
                            isWholeLine: true,
                            className: "synced-cursor-line",
                        },
                    },
                ],
            );
        });
        scheduleLineAlignment();
    };

    return (
        <>
            <MonacoEditorPane
                path="origin.mdx"
                value={origin}
                settings={settings}
                colorTheme={colorTheme}
                origin
                readOnly
                domReadOnly
                onMount={mountOrigin}
            />
            <MonacoEditorPane
                path="translate.mdx"
                value={translate}
                settings={settings}
                colorTheme={colorTheme}
                readOnly={disabled}
                onMount={mountTranslate}
                onChange={onChange}
            />
        </>
    );
}
