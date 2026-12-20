import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Languages } from "lucide-react";

interface LanguageDropdownProps {
    value: string;
    languages: string[];
    ariaLabel?: string;
    className?: string;
    disabled?: boolean;
    formatValue?: (language: string) => string;
    icon?: React.ReactNode;
    onChange: (language: string) => void;
}

export function LanguageDropdown({
    value,
    languages,
    ariaLabel = "Working language",
    className,
    disabled = false,
    formatValue = (language: string) => language,
    icon = <Languages size={16} />,
    onChange,
}: LanguageDropdownProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const options = languages.length ? languages : [value || "en"];
    const activeValue = value || options[0] || "en";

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

    return (
        <div
            className={`language-select${className ? ` ${className}` : ""}`}
            ref={rootRef}
        >
            <button
                className="language-trigger"
                type="button"
                disabled={disabled}
                onClick={() => setOpen((visible) => !visible)}
                aria-haspopup="listbox"
                aria-expanded={open}
            >
                {icon}
                <span>{formatValue(activeValue)}</span>
                <ChevronDown size={14} />
            </button>
            {open ? (
                <div
                    className="language-menu"
                    role="listbox"
                    aria-label={ariaLabel}
                >
                    {options.map((lang) => (
                        <button
                            type="button"
                            role="option"
                            aria-selected={lang === activeValue}
                            className={lang === activeValue ? "active" : ""}
                            key={lang}
                            onClick={() => {
                                onChange(lang);
                                setOpen(false);
                            }}
                        >
                            {formatValue(lang)}
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    );
}
