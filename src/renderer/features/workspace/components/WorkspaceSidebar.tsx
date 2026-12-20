import { AlertTriangle, Search } from "lucide-react";
import type { DocFile, ProjectState } from "../../../../shared/types";
import { folderNameFromPath } from "../../../utils/paths";
import { FileTree } from "./FileTree";

interface WorkspaceSidebarProps {
    project: ProjectState;
    files: DocFile[];
    selectedPath?: string;
    filter: string;
    isSeparatedToml: boolean;
    onFilterChange: (value: string) => void;
    onSelectFile: (file: DocFile) => void;
}

export function WorkspaceSidebar({
    project,
    files,
    selectedPath,
    filter,
    isSeparatedToml,
    onFilterChange,
    onSelectFile,
}: WorkspaceSidebarProps) {
    return (
        <aside className="sidebar">
            <div className="sidebar-top">
                <div>
                    <div className="project-label">
                        {folderNameFromPath(project.rootPath)}
                    </div>
                    <div className="project-path" title={project.rootPath}>
                        {project.rootPath}
                    </div>
                    {project.validation.warnings.length ? (
                        <div
                            className="project-warning"
                            title={project.validation.warnings.join("\n")}
                        >
                            <AlertTriangle size={13} />
                            <span>{project.validation.warnings.length} project warning</span>
                        </div>
                    ) : null}
                </div>
            </div>
            <label className="search-box">
                <Search size={15} />
                <input
                    value={filter}
                    onChange={(event) => onFilterChange(event.target.value)}
                    placeholder={isSeparatedToml ? "Filter TOML" : "Filter docs"}
                />
            </label>
            <FileTree
                files={files}
                selected={selectedPath}
                onSelect={onSelectFile}
            />
        </aside>
    );
}
