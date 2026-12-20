import type { MutableRefObject } from "react";
import type { LoadedDocument, TranslationBlock } from "../../../../shared/types";
import type { AppSettings } from "../../../../components/setting";
import { SyncedMdxEditors } from "../../editor";
import { normalizeTomlText } from "../../../utils/documentText";
import { BlockTable } from "./BlockTable";
import type { DocumentView, StatusState } from "../types";

interface DocumentContentProps {
    document: LoadedDocument | null;
    documentView: DocumentView;
    blocks: TranslationBlock[];
    currentBlock?: TranslationBlock;
    currentBlockIndex: number;
    displayedOrigin: string;
    referenceLanguage: string;
    progress: number;
    status: StatusState;
    isSeparatedToml: boolean;
    settings: AppSettings;
    colorTheme: "light" | "dark";
    formatActionRef: MutableRefObject<(() => void) | null>;
    onOpenBlock: (index: number) => void;
    onOpenBlockByKey: (key: string) => void;
    onTranslationChange: (value: string) => void;
}

export function DocumentContent(props: DocumentContentProps) {
    const { documentView, onOpenBlock, ...detailProps } = props;
    const { document, blocks, isSeparatedToml } = detailProps;

    if (documentView === "list") {
        return document?.tomlExists ? (
            <BlockTable blocks={blocks} onOpenBlock={onOpenBlock} />
        ) : (
            <div className="empty-state">
                {isSeparatedToml
                    ? "No TOML file for this entry."
                    : "No TOML file for this document. Run rebuild."}
            </div>
        );
    }

    return <TranslationDetail {...detailProps} />;
}

function TranslationDetail({
    document,
    blocks,
    currentBlock,
    currentBlockIndex,
    displayedOrigin,
    referenceLanguage,
    progress,
    status,
    isSeparatedToml,
    settings,
    colorTheme,
    formatActionRef,
    onOpenBlockByKey,
    onTranslationChange,
}: Pick<
    DocumentContentProps,
    | "document"
    | "blocks"
    | "currentBlock"
    | "currentBlockIndex"
    | "displayedOrigin"
    | "referenceLanguage"
    | "progress"
    | "status"
    | "isSeparatedToml"
    | "settings"
    | "colorTheme"
    | "formatActionRef"
    | "onOpenBlockByKey"
    | "onTranslationChange"
>) {
    return (
        <main className="translation-structure">
            <div className="structure-header">
                <div className="origin-heading">
                    <span>Original</span>
                    {referenceLanguage ? (
                        <span className="origin-reference">
                            Reference on {referenceLanguage.toUpperCase()}
                        </span>
                    ) : null}
                </div>
                <div className="translation-heading">
                    <span>Translation</span>
                    <button
                        className="format-table-button"
                        type="button"
                        disabled={status.kind === "saving" || status.kind === "rebuilding"}
                        onClick={() => formatActionRef.current?.()}
                        title={`Format Markdown tables (${/Mac/i.test(navigator.platform) ? "Shift+Option+F" : "Shift+Alt+F"})`}
                    >
                        格式化表格
                    </button>
                </div>
            </div>
            <div className="blocks">
                {currentBlock ? (
                    <article
                        className="block-pair single-block"
                        key={currentBlock.key || currentBlockIndex}
                    >
                        <div className="block-title">
                            <span>Block {currentBlockIndex + 1}</span>
                            <code>{currentBlock.key}</code>
                        </div>
                        <SyncedMdxEditors
                            origin={normalizeTomlText(displayedOrigin)}
                            translate={normalizeTomlText(currentBlock.translate)}
                            blocks={blocks}
                            onOpenBlockByKey={onOpenBlockByKey}
                            disabled={
                                status.kind === "saving" || status.kind === "rebuilding"
                            }
                            settings={settings}
                            colorTheme={colorTheme}
                            formatActionRef={formatActionRef}
                            onChange={onTranslationChange}
                        />
                        <div className="editor-progress" aria-label="Block progress">
                            <div style={{ width: `${progress}%` }} />
                        </div>
                    </article>
                ) : (
                    <div className="empty-state">
                        {document?.tomlExists
                            ? "No TOML blocks"
                            : isSeparatedToml
                              ? "No TOML file for this entry."
                              : "No TOML file for this document. Run rebuild."}
                    </div>
                )}
            </div>
        </main>
    );
}
