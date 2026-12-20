import type { StatusState } from "./types";

export const emptyStatus: StatusState = { kind: "idle", message: "Ready" };
export const DEFAULT_ORIGIN_REFERENCE = "__origin__";
