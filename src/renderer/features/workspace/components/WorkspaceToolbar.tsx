import {
    ArrowLeft,
    ArrowRight,
    FileTypeCorner,
    Hash,
    Loader2,
    RefreshCw,
    Save,
} from "lucide-react";
import type { DocFile, LoadedDocument, TranslationBlock } from "../../../../shared/types";
import { LanguageDropdown } from "../../../components/LanguageDropdown";
import { filenameFromPath } from "../../../utils/paths";
import { DEFAULT_ORIGIN_REFERENCE } from "../constants";
import type { DocumentView, StatusState } from "../types";

interface WorkspaceToolbarProps {
    selectedFile: DocFile | null;
    documentView: DocumentView;
    dirty: boolean;
    referenceLanguage: string;
    referenceLanguages: string[];
    language: string;
    languages: string[];
    blocks: TranslationBlock[];
    blockInputValue: string;
    blockPosition: string;
    canGoPrevious: boolean;
    canGoNext: boolean;
    document: LoadedDocument | null;
    isSeparatedToml: boolean;
    status: StatusState;
    onDocumentViewChange: (view: DocumentView) => void;
    onReferenceLanguageChange: (language: string) => void;
    onLanguageChange: (language: string) => void;
    onBlockInputChange: (value: string) => void;
    onCommitBlockInput: (value: string) => void;
    onMoveToAdjacentBlock: (direction: -1 | 1) => void;
    onSave: (advanceAfterSave?: boolean) => void;
    onRebuild: () => void;
}

function CurrentFileControl({
    selectedFile,
    documentView,
    dirty,
    onDocumentViewChange,
}: Pick<
    WorkspaceToolbarProps,
    "selectedFile" | "documentView" | "dirty" | "onDocumentViewChange"
>) {
    return (
        <div className="current-file">
            <button
                type="button"
                disabled={!selectedFile || documentView !== "detail"}
                onClick={() => onDocumentViewChange("list")}
                title={
                    selectedFile && documentView === "detail"
                        ? "Back to all keys"
                        : (selectedFile?.relativePath ?? "No document selected")
                }
            >
                {filenameFromPath(selectedFile?.relativePath)}
            </button>
            {dirty ? <small>Unsaved</small> : null}
        </div>
    );
}

function LanguageControls({
    selectedFile,
    documentView,
    referenceLanguage,
    referenceLanguages,
    language,
    languages,
    status,
    onReferenceLanguageChange,
    onLanguageChange,
}: Pick<
    WorkspaceToolbarProps,
    | "selectedFile"
    | "documentView"
    | "referenceLanguage"
    | "referenceLanguages"
    | "language"
    | "languages"
    | "status"
    | "onReferenceLanguageChange"
    | "onLanguageChange"
>) {
    return (
        <>
            {selectedFile && documentView === "detail" ? (
                <LanguageDropdown
                    value={referenceLanguage || DEFAULT_ORIGIN_REFERENCE}
                    languages={[DEFAULT_ORIGIN_REFERENCE, ...referenceLanguages]}
                    ariaLabel="Origin reference language"
                    className="reference-language-dropdown"
                    disabled={
                        status.kind === "saving" || status.kind === "rebuilding"
                    }
                    formatValue={(value) =>
                        value === DEFAULT_ORIGIN_REFERENCE ? "origin" : value
                    }
                    icon={<FileTypeCorner size={16} />}
                    onChange={(value) =>
                        onReferenceLanguageChange(
                            value === DEFAULT_ORIGIN_REFERENCE ? "" : value,
                        )
                    }
                />
            ) : null}
            <LanguageDropdown
                value={language}
                languages={languages}
                onChange={onLanguageChange}
            />
        </>
    );
}

function BlockNavigationControls({
    selectedFile,
    documentView,
    blocks,
    blockInputValue,
    blockPosition,
    canGoPrevious,
    canGoNext,
    document,
    dirty,
    status,
    onBlockInputChange,
    onCommitBlockInput,
    onMoveToAdjacentBlock,
    onSave,
}: Pick<
    WorkspaceToolbarProps,
    | "selectedFile"
    | "documentView"
    | "blocks"
    | "blockInputValue"
    | "blockPosition"
    | "canGoPrevious"
    | "canGoNext"
    | "document"
    | "dirty"
    | "status"
    | "onBlockInputChange"
    | "onCommitBlockInput"
    | "onMoveToAdjacentBlock"
    | "onSave"
>) {
    if (!selectedFile || documentView !== "detail") return null;

    const busy = status.kind === "saving" || status.kind === "rebuilding";

    return (
        <>
            <label className="jump-control" title="Jump to block">
                <Hash size={15} />
                <input
                    type="number"
                    min="1"
                    max={Math.max(1, blocks.length)}
                    value={blockInputValue}
                    disabled={!blocks.length || busy}
                    onChange={(event) => onBlockInputChange(event.target.value)}
                    onBlur={(event) => onCommitBlockInput(event.currentTarget.value)}
                    onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        event.currentTarget.blur();
                    }}
                />
                <span>/ {blocks.length}</span>
            </label>
            <button
                className="toolbar-button preview-button"
                onClick={() => onMoveToAdjacentBlock(-1)}
                disabled={!canGoPrevious || busy}
                title="Previous key"
            >
                <ArrowLeft size={16} />
                Previous
            </button>
            <span className="block-counter">{blockPosition}</span>
            <button
                className="toolbar-button preview-button"
                onClick={() => onMoveToAdjacentBlock(1)}
                disabled={!canGoNext || busy}
                title="Next key"
            >
                Next
                <ArrowRight size={16} />
            </button>
            <button
                className="toolbar-button strong"
                onClick={() => onSave(true)}
                disabled={!dirty || !document || status.kind === "saving"}
            >
                {status.kind === "saving" ? (
                    <Loader2 className="spin" size={16} />
                ) : (
                    <Save size={16} />
                )}
                Save &amp; Next
            </button>
        </>
    );
}

function RebuildControl({
    selectedFile,
    isSeparatedToml,
    status,
    onRebuild,
}: Pick<
    WorkspaceToolbarProps,
    "selectedFile" | "isSeparatedToml" | "status" | "onRebuild"
>) {
    if (isSeparatedToml) return null;

    return (
        <button
            className="toolbar-button preview-button"
            onClick={onRebuild}
            disabled={!selectedFile || status.kind === "rebuilding"}
        >
            {status.kind === "rebuilding" ? (
                <Loader2 className="spin" size={16} />
            ) : (
                <RefreshCw size={16} />
            )}
            Rebuild
        </button>
    );
}

export function WorkspaceToolbar(props: WorkspaceToolbarProps) {
    return (
        <header className="topbar">
            <CurrentFileControl {...props} />
            <div className="toolbar">
                <LanguageControls {...props} />
                <BlockNavigationControls {...props} />
                <RebuildControl {...props} />
            </div>
        </header>
    );
}
