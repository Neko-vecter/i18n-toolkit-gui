import type * as Monaco from "monaco-editor";

function splitMarkdownTableRow(line: string): string[] {
    let value = line.trim();
    if (value.startsWith("|")) value = value.slice(1);
    if (value.endsWith("|") && !value.endsWith("\\|")) value = value.slice(0, -1);
    const cells: string[] = [];
    let cell = "";
    let escaped = false;
    for (const character of value) {
        if (character === "|" && !escaped) {
            cells.push(cell.trim());
            cell = "";
        } else {
            cell += character;
        }
        if (character === "\\") escaped = !escaped;
        else escaped = false;
    }
    cells.push(cell.trim());
    return cells;
}

export function formatMarkdownTables(value: string): string {
    const lines = value.split("\n");
    const isSeparator = (line: string) => {
        const cells = splitMarkdownTableRow(line);
        return line.includes("|") && cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell));
    };
    let fenceMarker: string | null = null;
    for (let index = 0; index < lines.length; index += 1) {
        const fence = lines[index].match(/^\s*(`{3,}|~{3,})/);
        if (fenceMarker) {
            if (fence && fence[1][0] === fenceMarker[0] && fence[1].length >= fenceMarker.length) {
                fenceMarker = null;
            }
            continue;
        }
        if (fence) {
            fenceMarker = fence[1];
            continue;
        }
        if (index === 0) continue;
        if (!lines[index - 1].includes("|") || !isSeparator(lines[index])) continue;
        const header = splitMarkdownTableRow(lines[index - 1]);
        const separator = splitMarkdownTableRow(lines[index]);
        let end = index + 1;
        while (
            end < lines.length &&
            lines[end].includes("|") &&
            !/^\s*(`{3,}|~{3,})/.test(lines[end])
        ) end += 1;
        const rows = lines
            .slice(index + 1, end)
            .map(splitMarkdownTableRow);
        const columnCount = Math.max(
            header.length,
            separator.length,
            ...rows.map((row) => row.length),
        );
        const formatRow = (cells: string[]) => {
            const normalized = [...cells];
            while (normalized.length < columnCount) normalized.push("");
            return `| ${normalized.join(" | ")} |`;
        };
        const formatted = [formatRow(header)];
        formatted.push(formatRow(Array.from({ length: columnCount }, (_, column) => {
            const alignment = separator[column] ?? "-";
            const left = alignment.startsWith(":");
            const right = alignment.endsWith(":");
            return `${left ? ":" : ""}-${right ? ":" : ""}`;
        })));
        for (const row of rows) {
            formatted.push(formatRow(row));
        }
        lines.splice(index - 1, end - index + 1, ...formatted);
        index = index - 1 + formatted.length;
    }
    return lines.join("\n");
}

let monacoMdxConfigured = false;

export function configureMonacoMdx(monacoInstance: typeof Monaco) {
    if (monacoMdxConfigured) {
        return;
    }

    monacoMdxConfigured = true;
    monacoInstance.languages.register({
        id: "mdx",
        extensions: [".mdx", ".md"],
    });
    monacoInstance.languages.setLanguageConfiguration("mdx", {
        comments: {
            blockComment: ["{/*", "*/}"],
        },
        brackets: [
            ["{", "}"],
            ["[", "]"],
            ["(", ")"],
        ],
        autoClosingPairs: [
            { open: "{", close: "}" },
            { open: "[", close: "]" },
            { open: "(", close: ")" },
            { open: "<", close: ">", notIn: ["string"] },
            { open: '"', close: '"', notIn: ["string"] },
            { open: "'", close: "'", notIn: ["string"] },
            { open: "/*", close: "*/", notIn: ["string"] },
        ],
        surroundingPairs: [
            { open: "{", close: "}" },
            { open: "[", close: "]" },
            { open: "(", close: ")" },
            { open: "<", close: ">" },
            { open: '"', close: '"' },
            { open: "'", close: "'" },
            { open: "`", close: "`" },
            { open: "_", close: "_" },
            { open: "*", close: "*" },
        ],
    });

    monacoInstance.languages.setMonarchTokensProvider("mdx", {
        defaultToken: "",
        tokenPostfix: ".mdx",
        tokenizer: {
            root: [
                [/^---\s*$/, "delimiter.frontmatter", "@yamlFrontmatter"],
                [/^\+\+\+\s*$/, "delimiter.frontmatter", "@tomlFrontmatter"],
                [
                    /^(\s{0,3})(`{3,}|~{3,})(\s*[\w-]+)?(.*)$/,
                    [
                        "",
                        "delimiter.code",
                        "meta.code.info",
                        { token: "meta.code.attrs", next: "@codeblock" },
                    ],
                ],
                [/^(import|export)\b.*$/, "keyword.esm"],
                [/^\s{0,3}(#{1,6})(?=\s|$)/, "keyword.heading", "@heading"],
                [/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/, "delimiter.thematic"],
                [/^\s{0,3}>\s?/, "comment.quote"],
                [
                    /^(\s{0,3}[-+*])((?:\s+\[[ xX]\])?)/,
                    ["keyword.list", "keyword.task"],
                ],
                [
                    /^(\s{0,3}\d+\.)((?:\s+\[[ xX]\])?)/,
                    ["keyword.list", "keyword.task"],
                ],
                [
                    /(\{\{)([^{}\r\n]+)(\}\})/,
                    [
                        "delimiter.blockReference",
                        "constant.blockReference",
                        "delimiter.blockReference",
                    ],
                ],
                [/^\s{0,3}\[[^\]]+\]:/, "string.link.definition"],
                [/^\s*\|.*\|\s*$/, "markup.table"],
                [/^(\s*)(:{3,})\s*$/, ["", "delimiter.admonition"]],
                [
                    /^(\s*)(:{3,})([A-Za-z][\w-]*)(\[)([^\]]*)(\])(\{[^}]*\})\s*$/,
                    [
                        "",
                        "delimiter.admonition",
                        "keyword.admonition",
                        "delimiter.admonition",
                        "string.admonition.title",
                        "delimiter.admonition",
                        "meta.admonition.attributes",
                    ],
                ],
                [
                    /^(\s*)(:{3,})([A-Za-z][\w-]*)(\[)([^\]]*)(\])\s*$/,
                    [
                        "",
                        "delimiter.admonition",
                        "keyword.admonition",
                        "delimiter.admonition",
                        "string.admonition.title",
                        "delimiter.admonition",
                    ],
                ],
                [
                    /^(\s*)(:{3,})([A-Za-z][\w-]*)(\{[^}]*\})\s*$/,
                    [
                        "",
                        "delimiter.admonition",
                        "keyword.admonition",
                        "meta.admonition.attributes",
                    ],
                ],
                [
                    /^(\s*)(:{3,})([A-Za-z][\w-]*)(\s+)(.+)$/,
                    [
                        "",
                        "delimiter.admonition",
                        "keyword.admonition",
                        "",
                        "string.admonition.title",
                    ],
                ],
                [
                    /^(\s*)(:{3,})([A-Za-z][\w-]*)\s*$/,
                    ["", "delimiter.admonition", "keyword.admonition"],
                ],
                [/\{\/\*/, "comment", "@jsxComment"],
                [/<!--/, "comment", "@htmlComment"],
                [/<\/?(?=[A-Za-z])/, "delimiter.jsx", "@jsxTag"],
                [/\{/, "delimiter.expression", "@mdxExpression"],
                { include: "@markdownInline" },
            ],
            yamlFrontmatter: [
                [/^---\s*$/, "delimiter.frontmatter", "@pop"],
                [/^\s*#.*$/, "comment.frontmatter"],
                [/^\w[\w-]*(?=\s*:)/, "attribute.name"],
                [/:\s*/, "delimiter"],
                [/.*$/, "string.yaml"],
            ],
            tomlFrontmatter: [
                [/^\+\+\+\s*$/, "delimiter.frontmatter", "@pop"],
                [/^\s*#.*$/, "comment.frontmatter"],
                [/^\s*\[[^\]]+\]/, "type.toml"],
                [/^\s*[\w.-]+(?=\s*=)/, "attribute.name"],
                [/=/, "delimiter"],
                [/.*$/, "string.toml"],
            ],
            codeblock: [
                [/^\s*(`{3,}|~{3,})\s*$/, "delimiter.code", "@pop"],
                [/.*$/, "string.code"],
            ],
            heading: [[/$/, "", "@pop"], { include: "@markdownInline" }],
            markdownInline: [
                [
                    /(\{\{)([^{}\r\n]+)(\}\})/,
                    [
                        "delimiter.blockReference",
                        "constant.blockReference",
                        "delimiter.blockReference",
                    ],
                ],
                [/\\[\\`*_[\]{}()#+\-.!|<>]/, "constant.escape"],
                [
                    /&(?:#\d+|#x[\da-fA-F]+|[a-zA-Z][\w.-]+);/,
                    "constant.character.reference",
                ],
                [/!\[[^\]]*\]\([^)]+\)/, "string.link.image"],
                [/\[[^\]]+\]\([^)]+\)/, "string.link"],
                [/\[[^\]]+\]\[[^\]]*\]/, "string.link.reference"],
                [/https?:\/\/[^\s<)]+/, "string.link.autolink"],
                [/@[A-Za-z0-9][\w-]*/, "constant.github.mention"],
                [/#\d+\b/, "constant.github.reference"],
                [/:[A-Za-z0-9_+-]+:/, "constant.gemoji"],
                [/`+[^`]*`+/, "string.inlineCode"],
                [/~~[^~]+~~/, "strikethrough"],
                [/\*\*[^*]+?\*\*/, "strong"],
                [/__[^_]+?__/, "strong"],
                [/\*[^*\s][^*]*\*/, "emphasis"],
                [/_[^_\s][^_]*_/, "emphasis"],
            ],
            mdxExpression: [
                [/\{\/\*/, "comment", "@jsxComment"],
                [/\/\*/, "comment", "@jsBlockComment"],
                [/\/\/.*$/, "comment"],
                [
                    /(\{\{)([^{}\r\n]+)(\}\})/,
                    [
                        "delimiter.blockReference",
                        "constant.blockReference",
                        "delimiter.blockReference",
                    ],
                ],
                [/\{/, "delimiter.expression", "@mdxExpression"],
                [/\}/, "delimiter.expression", "@pop"],
                [
                    /\b(?:await|break|case|catch|const|continue|default|do|else|finally|for|from|function|if|import|in|let|of|return|switch|throw|try|var|while|yield)\b/,
                    "keyword.js",
                ],
                [
                    /\b(?:true|false|null|undefined|NaN|Infinity)\b/,
                    "constant.language",
                ],
                [/\b[A-Z][\w$]*(?=\s*[({.])/, "support.class.component"],
                [/\b[\w$]+(?=\s*:)/, "attribute.name"],
                [/\d+(?:\.\d+)?/, "number"],
                [/"([^"\\]|\\.)*$/, "string.invalid"],
                [/'([^'\\]|\\.)*$/, "string.invalid"],
                [/`/, "string.template", "@templateString"],
                [/"/, "string", "@doubleString"],
                [/'/, "string", "@singleString"],
                [/[()[\].,?:;=+\-*/%&|!<>]+/, "delimiter"],
            ],
            jsxTag: [
                [/[A-Z][\w$]*(?:\.[A-Z][\w$]*)*/, "support.class.component"],
                [/[a-z][\w-]*/, "tag"],
                [/[A-Za-z_$][\w$-]*(?=\s*=)/, "attribute.name"],
                [/[A-Za-z_$][\w$-]*/, "attribute.name"],
                [/=/, "delimiter"],
                [/"([^"\\]|\\.)*"/, "attribute.value"],
                [/'([^'\\]|\\.)*'/, "attribute.value"],
                [/\{/, "delimiter.expression", "@mdxExpression"],
                [/\/?>/, "delimiter.jsx", "@pop"],
            ],
            jsxComment: [
                [/\*\/\}/, "comment", "@pop"],
                [/./, "comment"],
            ],
            jsBlockComment: [
                [/\*\//, "comment", "@pop"],
                [/./, "comment"],
            ],
            htmlComment: [
                [/-->/, "comment", "@pop"],
                [/./, "comment"],
            ],
            doubleString: [
                [/[^\\"]+/, "string"],
                [/\\./, "string.escape"],
                [/"/, "string", "@pop"],
            ],
            singleString: [
                [/[^\\']+/, "string"],
                [/\\./, "string.escape"],
                [/'/, "string", "@pop"],
            ],
            templateString: [
                [/[^\\`$]+/, "string.template"],
                [/\\./, "string.escape"],
                [/\$\{/, "delimiter.expression", "@mdxExpression"],
                [/`/, "string.template", "@pop"],
            ],
        },
    });

    monacoInstance.editor.defineTheme("i18n-mdx", {
        base: "vs",
        inherit: true,
        rules: [
            {
                token: "keyword.heading",
                foreground: "009a9c",
                fontStyle: "bold",
            },
            { token: "keyword.list", foreground: "00aeb0" },
            { token: "keyword.task", foreground: "009a9c" },
            { token: "keyword.import", foreground: "7a3f99" },
            { token: "keyword.export", foreground: "7a3f99" },
            { token: "keyword.esm", foreground: "7a3f99" },
            { token: "keyword.js", foreground: "7a3f99" },
            { token: "tag", foreground: "116b5f" },
            { token: "support.class.component", foreground: "0f766e" },
            { token: "attribute.name", foreground: "8a4b08" },
            { token: "attribute.value", foreground: "9a3412" },
            { token: "delimiter.bracket", foreground: "4b5563" },
            { token: "delimiter.jsx", foreground: "4b5563" },
            { token: "delimiter.expression", foreground: "009a9c" },
            {
                token: "delimiter.blockReference",
                foreground: "7a3f99",
                fontStyle: "bold",
            },
            {
                token: "constant.blockReference",
                foreground: "0f766e",
                fontStyle: "bold",
            },
            { token: "delimiter.code", foreground: "6b7280" },
            { token: "delimiter.frontmatter", foreground: "6b7280" },
            { token: "delimiter.thematic", foreground: "6b7280" },
            {
                token: "delimiter.admonition",
                foreground: "7a3f99",
                fontStyle: "bold",
            },
            {
                token: "keyword.admonition",
                foreground: "b45309",
                fontStyle: "bold",
            },
            { token: "string.admonition.title", foreground: "0f766e" },
            { token: "meta.admonition.attributes", foreground: "6b7280" },
            {
                token: "meta.code.info",
                foreground: "0f766e",
                fontStyle: "bold",
            },
            { token: "meta.code.attrs", foreground: "6b7280" },
            { token: "markup.table", foreground: "2563eb" },
            { token: "type.toml", foreground: "0f766e", fontStyle: "bold" },
            { token: "string", foreground: "9a3412" },
            { token: "string.template", foreground: "9a3412" },
            { token: "string.inlineCode", foreground: "b42318" },
            { token: "string.link", foreground: "1d4ed8" },
            { token: "constant", foreground: "0f766e" },
            { token: "number", foreground: "0f766e" },
            { token: "comment", foreground: "6a737d", fontStyle: "italic" },
            { token: "strong", fontStyle: "bold" },
            { token: "emphasis", fontStyle: "italic" },
            { token: "strikethrough", fontStyle: "strikethrough" },
        ],
        colors: {
            "editor.background": "#ffffff",
            "editorLineNumber.foreground": "#8a929b",
            "editorLineNumber.activeForeground": "#009a9c",
            "editorCursor.foreground": "#009a9c",
            "editor.selectionBackground": "#00c1c344",
            "editor.lineHighlightBackground": "#f3f7f822",
        },
    });

    monacoInstance.editor.defineTheme("i18n-mdx-dark", {
        base: "vs-dark",
        inherit: true,
        rules: [
            {
                token: "keyword.heading",
                foreground: "00fbfd",
                fontStyle: "bold",
            },
            { token: "keyword.list", foreground: "00dee0" },
            { token: "keyword.task", foreground: "00fbfd" },
            { token: "keyword.import", foreground: "c084fc" },
            { token: "keyword.export", foreground: "c084fc" },
            { token: "keyword.esm", foreground: "c084fc" },
            { token: "keyword.js", foreground: "c084fc" },
            { token: "tag", foreground: "5eead4" },
            { token: "support.class.component", foreground: "2dd4bf" },
            { token: "attribute.name", foreground: "fdba74" },
            { token: "attribute.value", foreground: "fca5a5" },
            { token: "delimiter.bracket", foreground: "cbd5e1" },
            { token: "delimiter.jsx", foreground: "cbd5e1" },
            { token: "delimiter.expression", foreground: "00fbfd" },
            {
                token: "delimiter.blockReference",
                foreground: "c084fc",
                fontStyle: "bold",
            },
            {
                token: "constant.blockReference",
                foreground: "5eead4",
                fontStyle: "bold",
            },
            { token: "delimiter.code", foreground: "94a3b8" },
            { token: "delimiter.frontmatter", foreground: "94a3b8" },
            { token: "delimiter.thematic", foreground: "94a3b8" },
            {
                token: "delimiter.admonition",
                foreground: "c084fc",
                fontStyle: "bold",
            },
            {
                token: "keyword.admonition",
                foreground: "fdba74",
                fontStyle: "bold",
            },
            { token: "string.admonition.title", foreground: "5eead4" },
            { token: "meta.admonition.attributes", foreground: "94a3b8" },
            {
                token: "meta.code.info",
                foreground: "5eead4",
                fontStyle: "bold",
            },
            { token: "meta.code.attrs", foreground: "94a3b8" },
            { token: "markup.table", foreground: "93c5fd" },
            { token: "type.toml", foreground: "5eead4", fontStyle: "bold" },
            { token: "string", foreground: "fca5a5" },
            { token: "string.template", foreground: "fca5a5" },
            { token: "string.inlineCode", foreground: "00d4d6" },
            { token: "string.link", foreground: "60a5fa" },
            { token: "constant", foreground: "5eead4" },
            { token: "number", foreground: "5eead4" },
            { token: "comment", foreground: "94a3b8", fontStyle: "italic" },
            { token: "strong", fontStyle: "bold" },
            { token: "emphasis", fontStyle: "italic" },
            { token: "strikethrough", fontStyle: "strikethrough" },
        ],
        colors: {
            "editor.background": "#0f1720",
            "editor.foreground": "#e5e7eb",
            "editorLineNumber.foreground": "#64748b",
            "editorLineNumber.activeForeground": "#00fbfd",
            "editorCursor.foreground": "#00fbfd",
            "editor.selectionBackground": "#00c1c355",
            "editor.lineHighlightBackground": "#1f293722",
        },
    });
}
