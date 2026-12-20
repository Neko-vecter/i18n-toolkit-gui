import type { ReactNode } from "react";
import { Minus, Square, X } from "lucide-react";

interface WindowFrameProps {
    platform: string;
    title: string;
    subtitle?: string;
    titlebarStart: ReactNode;
    titlebarActions: ReactNode;
    children: ReactNode;
}

export function WindowFrame({
    platform,
    title,
    subtitle,
    titlebarStart,
    titlebarActions,
    children,
}: WindowFrameProps) {
    const isMac = platform === "darwin";

    return (
        <div
            className={`window-shell ${isMac ? "platform-mac" : "platform-frameless"}`}
        >
            <header className="window-titlebar">
                <div className="titlebar-left">
                    {titlebarStart}
                    <div className="window-title">
                        <span>{title}</span>
                        {subtitle ? <small>{subtitle}</small> : null}
                    </div>
                </div>
                <div className="titlebar-actions">
                    {titlebarActions}
                    {!isMac ? (
                        <div
                            className="window-controls"
                            aria-label="Window controls"
                        >
                            <button
                                type="button"
                                onClick={() =>
                                    void window.i18nToolkit.windowMinimize()
                                }
                                title="Minimize"
                            >
                                <Minus size={15} />
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    void window.i18nToolkit.windowMaximize()
                                }
                                title="Maximize"
                            >
                                <Square size={12} />
                            </button>
                            <button
                                className="close"
                                type="button"
                                onClick={() =>
                                    void window.i18nToolkit.windowClose()
                                }
                                title="Close"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    ) : null}
                </div>
            </header>
            {children}
        </div>
    );
}
