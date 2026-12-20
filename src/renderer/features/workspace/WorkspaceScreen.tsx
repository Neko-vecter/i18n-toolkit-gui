import type { WorkspaceController } from "./useWorkspaceController";
import { toTomlText } from "../../utils/documentText";
import { DocumentContent } from "./components/DocumentContent";
import { WorkspaceSidebar } from "./components/WorkspaceSidebar";
import { WorkspaceStatus } from "./components/WorkspaceStatus";
import { WorkspaceToolbar } from "./components/WorkspaceToolbar";

interface WorkspaceScreenProps {
    controller: WorkspaceController;
}

export function WorkspaceScreen({ controller }: WorkspaceScreenProps) {
    const { project } = controller;
    if (!project) return null;

    return (
        <div className="app-shell">
            <WorkspaceSidebar
                project={project}
                files={controller.filteredDocs}
                selectedPath={controller.selectedFile?.relativePath}
                filter={controller.filter}
                isSeparatedToml={controller.isSeparatedToml}
                onFilterChange={controller.setFilter}
                onSelectFile={(file) => void controller.selectFile(file)}
            />
            <section className="workspace">
                <WorkspaceToolbar
                    selectedFile={controller.selectedFile}
                    documentView={controller.documentView}
                    dirty={controller.dirty}
                    referenceLanguage={controller.referenceLanguage}
                    referenceLanguages={controller.referenceLanguages}
                    language={controller.language}
                    languages={project.languages}
                    blocks={controller.blocks}
                    blockInputValue={controller.blockInputValue}
                    blockPosition={controller.blockPosition}
                    canGoPrevious={controller.canGoPrevious}
                    canGoNext={controller.canGoNext}
                    document={controller.document}
                    isSeparatedToml={controller.isSeparatedToml}
                    status={controller.status}
                    onDocumentViewChange={controller.setDocumentView}
                    onReferenceLanguageChange={controller.setReferenceLanguage}
                    onLanguageChange={(language) => void controller.switchLanguage(language)}
                    onBlockInputChange={controller.setBlockInputValue}
                    onCommitBlockInput={(value) => void controller.commitBlockInput(value)}
                    onMoveToAdjacentBlock={(direction) =>
                        void controller.moveToAdjacentBlock(direction)
                    }
                    onSave={(advanceAfterSave) => void controller.save(advanceAfterSave)}
                    onRebuild={() => void controller.rebuild()}
                />
                <WorkspaceStatus
                    status={controller.status}
                    lastLog={controller.lastLog}
                    showLog={controller.showLog}
                    onToggleLog={() =>
                        controller.setShowLog((visible) => !visible)
                    }
                    onCloseLog={() => controller.setShowLog(false)}
                />
                {!controller.selectedFile ? (
                    <div className="empty-state">
                        {controller.isSeparatedToml
                            ? "Select a TOML file"
                            : "Select a document"}
                    </div>
                ) : (
                    <DocumentContent
                        document={controller.document}
                        documentView={controller.documentView}
                        blocks={controller.blocks}
                        currentBlock={controller.currentBlock}
                        currentBlockIndex={controller.currentBlockIndex}
                        displayedOrigin={controller.displayedOrigin}
                        referenceLanguage={controller.referenceLanguage}
                        progress={controller.progress}
                        status={controller.status}
                        isSeparatedToml={controller.isSeparatedToml}
                        settings={controller.settings}
                        colorTheme={controller.colorTheme}
                        formatActionRef={controller.formatTranslationRef}
                        onOpenBlock={controller.openBlock}
                        onOpenBlockByKey={controller.openBlockByKey}
                        onTranslationChange={(nextValue) => {
                            controller.setBlocks((current) =>
                                current.map((block, index) =>
                                    index === controller.currentBlockIndex
                                        ? {
                                              ...block,
                                              translate: toTomlText(
                                                  nextValue,
                                                  block.translate,
                                              ),
                                          }
                                        : block,
                                ),
                            );
                            controller.setDirty(true);
                        }}
                    />
                )}
            </section>
        </div>
    );
}
