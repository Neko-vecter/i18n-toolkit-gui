export function filenameFromPath(value?: string) {
    if (!value) {
        return "No document selected";
    }
    return value.split(/[\\/]/).pop() || value;
}

export function folderNameFromPath(value: string) {
    const normalized = value.replace(/[\\/]+$/, "");
    return normalized.split(/[\\/]/).pop() || normalized;
}
