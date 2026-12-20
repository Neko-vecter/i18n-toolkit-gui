import { FolderOpen, Languages, Upload } from "lucide-react";
import styles from "./styles.module.css";

interface ProjectPickerProps {
    onChoose: () => void;
    recentProjects: string[];
    onOpenRecent: (projectPath: string) => void;
    errorMessage?: string;
}

interface RecentProjectButtonProps
    extends Pick<ProjectPickerProps, "onOpenRecent"> {
    projectPath: string;
}

function folderNameFromPath(value: string) {
    const normalized = value.replace(/[\\/]+$/, "");
    return normalized.split(/[\\/]/).pop() || normalized;
}

function ProjectPickerHeading() {
    return (
        <div className={styles.heading}>
            <div className={styles.mark}>
                <Languages size={28} />
            </div>
            <div>
                <h1>i18n Toolkit</h1>
                <p>
                    Open a translation project or continue where you left off.
                </p>
            </div>
        </div>
    );
}

function OpenProjectCard({
    onChoose,
}: Pick<ProjectPickerProps, "onChoose">) {
    return (
        <section className={styles.card}>
            <div>
                <h2>Open project</h2>
                <p>
                    Select a Docusaurus project with <code>docs/</code>, or a
                    separated TOML project with <code>i18n-project.toml</code>.
                </p>
            </div>
            <button
                className={styles.openButton}
                type="button"
                onClick={onChoose}
            >
                <Upload size={18} />
                Choose project
            </button>
        </section>
    );
}

function RecentProjectButton({
    projectPath,
    onOpenRecent,
}: RecentProjectButtonProps) {
    return (
        <button
            className={styles.recentProjectButton}
            type="button"
            onClick={() => onOpenRecent(projectPath)}
            title={projectPath}
        >
            <FolderOpen size={16} />
            <span>{folderNameFromPath(projectPath)}</span>
            <small>{projectPath}</small>
        </button>
    );
}

function RecentProjectsCard({
    recentProjects,
    onOpenRecent,
}: Pick<ProjectPickerProps, "recentProjects" | "onOpenRecent">) {
    const visibleRecentProjects = recentProjects.slice(0, 2);

    return (
        <section className={styles.card} aria-label="Recent projects">
            <div>
                <h2>Recent projects</h2>
                <p>Quickly reopen a project you worked on recently.</p>
            </div>
            {visibleRecentProjects.length ? (
                <div className={styles.recentProjectList}>
                    {visibleRecentProjects.map((projectPath) => (
                        <RecentProjectButton
                            key={projectPath}
                            projectPath={projectPath}
                            onOpenRecent={onOpenRecent}
                        />
                    ))}
                </div>
            ) : (
                <div className={styles.empty}>No recent projects yet.</div>
            )}
        </section>
    );
}

export function ProjectPicker({
    onChoose,
    recentProjects,
    onOpenRecent,
    errorMessage,
}: ProjectPickerProps) {
    return (
        <main className={styles.root}>
            <ProjectPickerHeading />
            <div className={styles.cards}>
                <OpenProjectCard onChoose={onChoose} />
                <RecentProjectsCard
                    recentProjects={recentProjects}
                    onOpenRecent={onOpenRecent}
                />
            </div>
            {errorMessage ? (
                <p className={styles.error}>{errorMessage}</p>
            ) : null}
        </main>
    );
}
