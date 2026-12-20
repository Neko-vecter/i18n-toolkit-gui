import { AlertTriangle, Settings, Upload } from "lucide-react";
import { ControlPanel } from "../../components/setting";
import { ProjectMenu } from "../../components/menus";
import { ProjectPicker } from "../../components/project-picker";
import { WorkspaceScreen, useWorkspaceController } from "../features/workspace";
import { WindowFrame } from "../layouts/WindowFrame";
import { folderNameFromPath } from "../utils/paths";

export function App() {
    if (!window.i18nToolkit) {
        return (
            <main className="picker">
                <section className="picker-panel">
                    <div className="mark">
                        <AlertTriangle size={32} />
                    </div>
                    <h1>Electron API unavailable</h1>
                    <p className="error-text">
                        Preload did not load. Restart with <code>yarn dev</code>{" "}
                        so Electron main and preload are rebuilt.
                    </p>
                </section>
            </main>
        );
    }

    return <WorkspaceApplication />;
}

function WorkspaceApplication() {
    const workspace = useWorkspaceController();
    const { project } = workspace;

    return (
        <WindowFrame
            platform={workspace.platform}
            title={project ? folderNameFromPath(project.rootPath) : "i18n Toolkit"}
            subtitle={
                project
                    ? project.mode === "separated-toml"
                        ? "Separated TOML"
                        : "Docusaurus"
                    : undefined
            }
            titlebarStart={
                <ProjectMenu
                    recentProjects={workspace.recentProjects}
                    hasProject={Boolean(project)}
                    onChooseProject={() => void workspace.chooseProject()}
                    onOpenRecent={(path) => void workspace.openRecentProject(path)}
                    onCloseProject={() => void workspace.closeProject()}
                />
            }
            titlebarActions={
                <>
                    <button
                        className="titlebar-tool"
                        type="button"
                        onClick={() => void workspace.chooseProject()}
                        title="Open project"
                    >
                        <Upload size={14} />
                    </button>
                    <button
                        className="titlebar-tool"
                        type="button"
                        onClick={() => workspace.setControlPanelOpen(true)}
                        title="Config"
                    >
                        <Settings size={14} />
                    </button>
                </>
            }
        >
            {project ? (
                <WorkspaceScreen controller={workspace} />
            ) : (
                <ProjectPicker
                    onChoose={() => void workspace.chooseProject()}
                    recentProjects={workspace.recentProjects}
                    onOpenRecent={(path) => void workspace.openRecentProject(path)}
                    errorMessage={
                        workspace.status.kind === "error"
                            ? workspace.status.message
                            : undefined
                    }
                />
            )}
            <ControlPanel
                open={workspace.controlPanelOpen}
                settings={workspace.settings}
                onChange={workspace.updateSettings}
                onClose={() => workspace.setControlPanelOpen(false)}
            />
        </WindowFrame>
    );
}
