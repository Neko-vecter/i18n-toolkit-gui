import type { TranslationBlock } from "../../../../shared/types";
import { normalizeTomlText, previewText } from "../../../utils/documentText";

interface BlockTableProps {
    blocks: TranslationBlock[];
    onOpenBlock: (index: number) => void;
}

export function BlockTable({
    blocks,
    onOpenBlock,
}: BlockTableProps) {
    if (!blocks.length) {
        return (
            <main className="block-list">
                <div className="empty-state">No TOML blocks</div>
            </main>
        );
    }

    return (
        <main className="block-list">
            <div
                className="block-table"
                role="table"
                aria-label="Translation blocks"
            >
                <div className="block-table-row block-table-head" role="row">
                    <div role="columnheader">key</div>
                    <div role="columnheader">origin</div>
                    <div role="columnheader">translate</div>
                </div>
                {blocks.map((block, index) => (
                    <div
                        className="block-table-row"
                        role="row"
                        key={block.key || index}
                    >
                        <button
                            type="button"
                            className="key-cell"
                            onClick={() => onOpenBlock(index)}
                            title={block.key}
                        >
                            {block.key}
                        </button>
                        <button
                            type="button"
                            onClick={() => onOpenBlock(index)}
                            title={normalizeTomlText(block.origin)}
                        >
                            {previewText(block.origin)}
                        </button>
                        <button
                            type="button"
                            onClick={() => onOpenBlock(index)}
                            title={normalizeTomlText(block.translate)}
                        >
                            {previewText(block.translate)}
                        </button>
                    </div>
                ))}
            </div>
        </main>
    );
}
