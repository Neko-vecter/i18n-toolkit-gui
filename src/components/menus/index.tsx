import { useEffect, useRef, useState } from "react";
import styles from "./styles.module.css";

interface ProjectMenuProps {
    recentProjects: string[];
    hasProject: boolean;
    onChooseProject: () => void;
    onOpenRecent: (projectPath: string) => void;
    onCloseProject: () => void;
}

function folderNameFromPath(value: string) {
    const normalized = value.replace(/[\\/]+$/, "");
    return normalized.split(/[\\/]/).pop() || normalized;
}

interface RecentProjectsProps
    extends Pick<ProjectMenuProps, "recentProjects" | "onOpenRecent"> {}

function RecentProjects({ recentProjects, onOpenRecent }: RecentProjectsProps) {
    const visibleRecentProjects = recentProjects.slice(0, 5);

    return (
        <>
            <div className={styles.label}>Recent Projects</div>
            {visibleRecentProjects.length ? (
                visibleRecentProjects.map((projectPath) => (
                    <button
                        key={projectPath}
                        type="button"
                        role="menuitem"
                        title={projectPath}
                        onClick={() => onOpenRecent(projectPath)}
                    >
                        {folderNameFromPath(projectPath)}
                    </button>
                ))
            ) : (
                <div className={styles.empty}>No recent projects</div>
            )}
        </>
    );
}

export function ProjectMenu({
    recentProjects,
    hasProject,
    onChooseProject,
    onOpenRecent,
    onCloseProject,
}: ProjectMenuProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) {
            return;
        }

        const handlePointerDown = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false);
            }
        };

        window.addEventListener("pointerdown", handlePointerDown);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("pointerdown", handlePointerDown);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const chooseProject = () => {
        setOpen(false);
        onChooseProject();
    };

    const openRecentProject = (projectPath: string) => {
        setOpen(false);
        onOpenRecent(projectPath);
    };

    const closeProject = () => {
        setOpen(false);
        onCloseProject();
    };

    return (
        <div className={styles.root} ref={rootRef}>
            <button
                className={styles.trigger}
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen((visible) => !visible)}
            >
                Project
            </button>
            {open ? (
                <div className={styles.menu} role="menu" aria-label="Project">
                    <button type="button" role="menuitem" onClick={chooseProject}>
                        Open Project...
                    </button>
                    <RecentProjects
                        recentProjects={recentProjects}
                        onOpenRecent={openRecentProject}
                    />
                    <div className={styles.divider} />
                    <button
                        type="button"
                        role="menuitem"
                        disabled={!hasProject}
                        onClick={closeProject}
                    >
                        Close Project
                    </button>
                </div>
            ) : null}
        </div>
    );
}
