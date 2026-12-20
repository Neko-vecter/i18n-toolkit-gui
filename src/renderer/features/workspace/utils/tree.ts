import type { DocFile } from "../../../../shared/types";

export interface TreeNode {
    name: string;
    path: string;
    children: Map<string, TreeNode>;
    file?: DocFile;
}

export function buildTree(files: DocFile[]) {
    const root: TreeNode = { name: "docs", path: "", children: new Map() };
    for (const file of files) {
        const parts = file.relativePath.split("/");
        let current = root;

        parts.forEach((part, index) => {
            const nodePath = parts.slice(0, index + 1).join("/");
            if (!current.children.has(part)) {
                current.children.set(part, {
                    name: part,
                    path: nodePath,
                    children: new Map(),
                });
            }
            current = current.children.get(part)!;
            if (index === parts.length - 1) {
                current.file = file;
            }
        });
    }
    return root;
}
