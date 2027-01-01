// names and members that one Node has and another has not
export function tTemporal(): string { return typeof Temporal }
export function tFloat16(): string { return typeof Float16Array }
export function tIter(): string { return typeof Iterator }
export function inMap(x: unknown): boolean { return x instanceof Map && "getOrInsert" in x }
export function inDate(x: unknown): boolean { return x instanceof Date && "toTemporalInstant" in x }
export function inAny(x: unknown): boolean { return typeof x === "object" && x !== null && "toTemporalInstant" in x }
export function inList(x: unknown): boolean { return Array.isArray(x) && "toSorted" in x }
export function wf(s: string): boolean { return s.isWellFormed() }
export function esc(s: string): string { return s.trimEnd() }
