export function normalizeTomlText(value: string) {
    return value.startsWith("\n") ? value.slice(1) : value;
}

export function lineCount(value: string) {
    return value.split(/\r\n|\r|\n/).length;
}

export function hasMatchingLineCount(origin: string, translate: string) {
    return (
        lineCount(normalizeTomlText(origin)) ===
        lineCount(normalizeTomlText(translate))
    );
}

export function toTomlText(value: string, original: string) {
    return original.startsWith("\n") ? `\n${value}` : value;
}

export function previewText(value: string) {
    const normalized = normalizeTomlText(value).replace(/\s+/g, " ").trim();
    return normalized || "Empty";
}
