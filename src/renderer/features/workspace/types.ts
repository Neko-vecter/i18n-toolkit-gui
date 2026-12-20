export type StatusKind =
    | "idle"
    | "loading"
    | "saving"
    | "rebuilding"
    | "error"
    | "success";

export type DocumentView = "list" | "detail";

export interface StatusState {
    kind: StatusKind;
    message: string;
}
