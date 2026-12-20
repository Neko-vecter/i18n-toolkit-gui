import { Check } from "lucide-react";
import type { StatusState } from "../types";

interface WorkspaceStatusProps {
    status: StatusState;
    lastLog: string;
    showLog: boolean;
    onToggleLog: () => void;
    onCloseLog: () => void;
}

export function WorkspaceStatus({
    status,
    lastLog,
    showLog,
    onToggleLog,
    onCloseLog,
}: WorkspaceStatusProps) {
    return (
        <>
            <div className={`status-line ${status.kind}`}>
                {status.kind === "success" ? <Check size={15} /> : null}
                <span>{status.message}</span>
                {lastLog ? (
                    <button className="log-toggle" onClick={onToggleLog}>
                        {showLog ? "Hide log" : "View log"}
                    </button>
                ) : null}
            </div>
            {showLog && lastLog ? (
                <section className="log-panel">
                    <div className="log-header">
                        <span>Rebuild log</span>
                        <button className="log-toggle" onClick={onCloseLog}>
                            Close
                        </button>
                    </div>
                    <pre>{lastLog}</pre>
                </section>
            ) : null}
        </>
    );
}
