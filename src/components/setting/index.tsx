import { useEffect, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import styles from "./styles.module.css";

export type ThemeMode = "light" | "dark" | "system";

export interface AppSettings {
    themeMode: ThemeMode;
    editorFontSize: number;
    editorLineHeight: number;
    tabSize: number;
    wordWrap: boolean;
    syncScroll: boolean;
    minimap: boolean;
    enableAiTranslation: boolean;
    qwenApiKey: string;
    qwenBaseUrl: string;
    qwenModel: string;
}

interface ControlPanelProps {
    open: boolean;
    settings: AppSettings;
    onChange: (settings: AppSettings) => void;
    onClose: () => void;
}

interface ControlPanelHeaderProps extends Pick<ControlPanelProps, "onClose"> {}

interface ThemeSettingProps extends Pick<AppSettings, "themeMode"> {
    onChange: (mode: ThemeMode) => void;
}

interface RangeSettingProps {
    label: string;
    id: string;
    min: string;
    max: string;
    value: number;
    suffix: string;
    onChange: (value: number) => void;
}

interface ToggleSettingsProps
    extends Pick<
        AppSettings,
        "wordWrap" | "syncScroll" | "minimap" | "enableAiTranslation"
    > {
    onChange: (
        key: keyof Pick<
            AppSettings,
            "wordWrap" | "syncScroll" | "minimap" | "enableAiTranslation"
        >,
        value: boolean,
    ) => void;
}

interface AISettingsProps
    extends Pick<AppSettings, "qwenApiKey" | "qwenBaseUrl" | "qwenModel"> {
    onChange: (
        key: keyof Pick<AppSettings, "qwenApiKey" | "qwenBaseUrl" | "qwenModel">,
        value: string,
    ) => void;
}

interface SettingsContentProps extends Pick<ControlPanelProps, "settings"> {
    onSettingChange<K extends keyof AppSettings>(
        key: K,
        value: AppSettings[K],
    ): void;
    onOpenShortcuts: () => void;
}

interface ShortcutSettingsProps {
    onOpen: () => void;
}

interface ShortcutDialogProps {
    onClose: () => void;
}

function ControlPanelHeader({ onClose }: ControlPanelHeaderProps) {
    return (
        <header className={styles.header}>
            <div>
                <span>Control panel</span>
                <small>Editor and appearance</small>
                <small>
                    i18n-toolkit {__VERSION__} {__GIT_COMMIT__}
                </small>
            </div>
            <button
                className="icon-button"
                type="button"
                onClick={onClose}
                title="Close control panel"
            >
                <ChevronRight size={17} />
            </button>
        </header>
    );
}

function ThemeSetting({ themeMode, onChange }: ThemeSettingProps) {
    return (
        <section className={styles.settingGroup}>
            <label>Theme</label>
            <div className={styles.segmented}>
                {(["light", "dark", "system"] as ThemeMode[]).map((mode) => (
                    <button
                        key={mode}
                        type="button"
                        className={
                            themeMode === mode ? styles.active : undefined
                        }
                        onClick={() => onChange(mode)}
                    >
                        {mode}
                    </button>
                ))}
            </div>
        </section>
    );
}

function RangeSetting({
    label,
    id,
    min,
    max,
    value,
    suffix,
    onChange,
}: RangeSettingProps) {
    return (
        <section className={styles.settingGroup}>
            <label htmlFor={id}>{label}</label>
            <div className={styles.rangeRow}>
                <input
                    id={id}
                    type="range"
                    min={min}
                    max={max}
                    value={value}
                    onChange={(event) => onChange(Number(event.target.value))}
                />
                <span>
                    {value}
                    {suffix}
                </span>
            </div>
        </section>
    );
}

function ToggleSettings({
    wordWrap,
    syncScroll,
    minimap,
    enableAiTranslation,
    onChange,
}: ToggleSettingsProps) {
    return (
        <section className={`${styles.settingGroup} ${styles.toggles}`}>
            <label>
                <input
                    type="checkbox"
                    checked={wordWrap}
                    onChange={(event) =>
                        onChange("wordWrap", event.target.checked)
                    }
                />
                Word wrap
            </label>
            <label>
                <input
                    type="checkbox"
                    checked={syncScroll}
                    onChange={(event) =>
                        onChange("syncScroll", event.target.checked)
                    }
                />
                Sync vertical scroll
            </label>
            <label>
                <input
                    type="checkbox"
                    checked={minimap}
                    onChange={(event) =>
                        onChange("minimap", event.target.checked)
                    }
                />
                Minimap
            </label>
            <label>
                <input
                    type="checkbox"
                    checked={enableAiTranslation}
                    onChange={(event) =>
                        onChange("enableAiTranslation", event.target.checked)
                    }
                />
                Enable AI translation
            </label>
        </section>
    );
}

function AISettings({
    qwenApiKey,
    qwenBaseUrl,
    qwenModel,
    onChange,
}: AISettingsProps) {
    return (
        <section className={`${styles.settingGroup} ${styles.aiSettings}`}>
            <label htmlFor="qwen-api-key">API key</label>
            <input
                id="qwen-api-key"
                type="password"
                autoComplete="off"
                placeholder="API key"
                value={qwenApiKey}
                onChange={(event) =>
                    onChange("qwenApiKey", event.target.value)
                }
            />
            <label htmlFor="qwen-base-url">API address</label>
            <input
                id="qwen-base-url"
                type="url"
                inputMode="url"
                autoComplete="url"
                placeholder="API base URL"
                value={qwenBaseUrl}
                onChange={(event) =>
                    onChange("qwenBaseUrl", event.target.value)
                }
            />
            <label htmlFor="qwen-model">Model</label>
            <input
                id="qwen-model"
                type="text"
                autoComplete="off"
                placeholder="Model name"
                value={qwenModel}
                onChange={(event) => onChange("qwenModel", event.target.value)}
            />
        </section>
    );
}

function ShortcutSettings({ onOpen }: ShortcutSettingsProps) {
    return (
        <section className={styles.settingGroup}>
            <label>Keyboard shortcuts</label>
            <button
                className={styles.shortcutButton}
                type="button"
                onClick={onOpen}
            >
                View shortcuts
            </button>
        </section>
    );
}

function SettingsContent({
    settings,
    onSettingChange,
    onOpenShortcuts,
}: SettingsContentProps) {
    return (
        <div className={styles.content}>
            <ThemeSetting
                themeMode={settings.themeMode}
                onChange={(mode) => onSettingChange("themeMode", mode)}
            />
            <RangeSetting
                label="Font size"
                id="font-size"
                min="11"
                max="18"
                value={settings.editorFontSize}
                suffix="px"
                onChange={(value) => onSettingChange("editorFontSize", value)}
            />
            <RangeSetting
                label="Line height"
                id="line-height"
                min="17"
                max="30"
                value={settings.editorLineHeight}
                suffix="px"
                onChange={(value) => onSettingChange("editorLineHeight", value)}
            />
            <RangeSetting
                label="Tab size"
                id="tab-size"
                min="2"
                max="8"
                value={settings.tabSize}
                suffix="sp"
                onChange={(value) => onSettingChange("tabSize", value)}
            />
            <ToggleSettings
                wordWrap={settings.wordWrap}
                syncScroll={settings.syncScroll}
                minimap={settings.minimap}
                enableAiTranslation={settings.enableAiTranslation}
                onChange={onSettingChange}
            />
            <AISettings
                qwenApiKey={settings.qwenApiKey}
                qwenBaseUrl={settings.qwenBaseUrl}
                qwenModel={settings.qwenModel}
                onChange={onSettingChange}
            />
            <ShortcutSettings onOpen={onOpenShortcuts} />
        </div>
    );
}

function ShortcutDialog({ onClose }: ShortcutDialogProps) {
    const formatTablesShortcut = /Mac/i.test(navigator.platform)
        ? "Shift + Option + F"
        : "Shift + Alt + F";

    return (
        <div className={styles.dialogBackdrop} onMouseDown={onClose}>
            <section
                className={styles.dialog}
                role="dialog"
                aria-modal="true"
                aria-label="Keyboard shortcuts"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <header>
                    <div>
                        <h2>Keyboard shortcuts</h2>
                        <p>Keyboard shortcuts for editing and navigation.</p>
                    </div>
                    <button
                        className="icon-button"
                        type="button"
                        onClick={onClose}
                        title="Close shortcuts"
                    >
                        <X size={17} />
                    </button>
                </header>
                <dl className={styles.shortcutList}>
                    <div>
                        <dt>Undo</dt>
                        <dd>{"Ctrl / ⌘ + Z"}</dd>
                    </div>
                    <div>
                        <dt>Save</dt>
                        <dd>{"Ctrl / ⌘ + S"}</dd>
                    </div>
                    <div>
                        <dt>Save and next key</dt>
                        <dd>{"Ctrl / ⌘ + N"}</dd>
                    </div>
                    <div>
                        <dt>Save and previous key</dt>
                        <dd>{"Ctrl / ⌘ + B"}</dd>
                    </div>
                    <div>
                        <dt>Format Markdown tables</dt>
                        <dd>{formatTablesShortcut}</dd>
                    </div>
                </dl>
            </section>
        </div>
    );
}

export function ControlPanel({
    open,
    settings,
    onChange,
    onClose,
}: ControlPanelProps) {
    const [shortcutsOpen, setShortcutsOpen] = useState(false);

    useEffect(() => {
        if (!shortcutsOpen) return;
        const handleKeyDown = (event: KeyboardEvent) =>
            event.key === "Escape" && setShortcutsOpen(false);
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [shortcutsOpen]);

    if (!open) return null;

    const update = <K extends keyof AppSettings>(
        key: K,
        value: AppSettings[K],
    ) => onChange({ ...settings, [key]: value });

    return (
        <aside className={styles.panel} aria-label="Control panel">
            <ControlPanelHeader onClose={onClose} />
            <SettingsContent
                settings={settings}
                onSettingChange={update}
                onOpenShortcuts={() => setShortcutsOpen(true)}
            />
            {shortcutsOpen && (
                <ShortcutDialog onClose={() => setShortcutsOpen(false)} />
            )}
        </aside>
    );
}
