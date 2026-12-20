import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileText, Folder, FolderOpen } from "lucide-react";
import type { DocFile } from "../../../../shared/types";
import { buildTree, type TreeNode } from "../utils/tree";

interface FileTreeProps {
    files: DocFile[];
    selected?: string;
    onSelect: (file: DocFile) => void;
}

interface FileTreeNodeProps {
    node: TreeNode;
    depth: number;
    openPaths: Set<string>;
    selected?: string;
    onSelect: (file: DocFile) => void;
    onToggleFolder: (path: string) => void;
}

function FileTreeNode({
    node,
    depth,
    openPaths,
    selected,
    onSelect,
    onToggleFolder,
}: FileTreeNodeProps) {
    const children = [...node.children.values()].sort((a, b) => {
        if (!!a.file !== !!b.file) {
            return a.file ? 1 : -1;
        }
        return a.name.localeCompare(b.name);
    });

    return children.map((child) => {
        const isFile = Boolean(child.file);
        const isOpen = openPaths.has(child.path);
        const isSelected = child.file?.relativePath === selected;

        if (isFile && child.file) {
            return (
                <button
                    key={child.path}
                    className={`tree-row file-row ${isSelected ? "selected" : ""}`}
                    style={{ paddingLeft: 10 + depth * 12 }}
                    onClick={() => onSelect(child.file!)}
                    title={child.file.relativePath}
                >
                    <FileText size={15} />
                    <span>{child.name}</span>
                </button>
            );
        }

        return (
            <div key={child.path}>
                <button
                    className="tree-row folder-row"
                    style={{ paddingLeft: 8 + depth * 12 }}
                    onClick={() => onToggleFolder(child.path)}
                >
                    {isOpen ? (
                        <ChevronDown size={14} />
                    ) : (
                        <ChevronRight size={14} />
                    )}
                    {isOpen ? (
                        <FolderOpen size={15} />
                    ) : (
                        <Folder size={15} />
                    )}
                    <span>{child.name}</span>
                </button>
                {isOpen ? (
                    <FileTreeNode
                        node={child}
                        depth={depth + 1}
                        openPaths={openPaths}
                        selected={selected}
                        onSelect={onSelect}
                        onToggleFolder={onToggleFolder}
                    />
                ) : null}
            </div>
        );
    });
}

export function FileTree({ files, selected, onSelect }: FileTreeProps) {
    const tree = useMemo(() => buildTree(files), [files]);
    const [openPaths, setOpenPaths] = useState<Set<string>>(() => new Set([""]));

    useEffect(() => {
        if (!selected) return;

        const parts = selected.split("/");
        const expanded = new Set(openPaths);
        for (let index = 0; index < parts.length - 1; index += 1) {
            expanded.add(parts.slice(0, index + 1).join("/"));
        }
        setOpenPaths(expanded);
    }, [selected]);

    function toggleFolder(path: string) {
        const next = new Set(openPaths);
        if (next.has(path)) {
            next.delete(path);
        } else {
            next.add(path);
        }
        setOpenPaths(next);
    }

    return (
        <div className="file-tree">
            <FileTreeNode
                node={tree}
                depth={0}
                openPaths={openPaths}
                selected={selected}
                onSelect={onSelect}
                onToggleFolder={toggleFolder}
            />
        </div>
    );
}
