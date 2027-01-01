/* What another module reads, and a function that another module hands a match to (T-P6-839). */
export const MATCHED: readonly string[] = "a".match(/a/) ?? []
export const keysThere = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)
