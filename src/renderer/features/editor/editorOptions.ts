import type { AppSettings } from "../../../components/setting";
import type * as Monaco from "monaco-editor";

export function editorOptions(
    settings: AppSettings,
): Monaco.editor.IStandaloneEditorConstructionOptions {
    return {
        automaticLayout: true,
        fontFamily: '"Cascadia Code", "Fira Code", Consolas, monospace',
        fontSize: settings.editorFontSize,
        lineHeight: settings.editorLineHeight,
        lineNumbers: "on",
        minimap: { enabled: settings.minimap },
        renderLineHighlight: "line",
        scrollBeyondLastLine: false,
        scrollbar: {
            alwaysConsumeMouseWheel: false,
            horizontalScrollbarSize: 10,
            verticalScrollbarSize: 10,
        },
        detectIndentation: false,
        insertSpaces: true,
        tabSize: settings.tabSize,
        // Match VS Code's hover behavior: let Monaco place the tooltip on the
        // side with more available viewport space.
        fixedOverflowWidgets: true,
        hover: { enabled: true, above: false, sticky: true },
        wordWrap: settings.wordWrap ? "on" : "off",
        wrappingIndent: "same",
    };
}
