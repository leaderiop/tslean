// T-P6-215: an element at a place of another type than `unknown`. The checker types it `any`, assignable to every type, and no test
// proved the claim: the carrier is converted to no other type.

function sized(s: string): number { return s.length }
export function returned(v: unknown): string { return Array.isArray(v) ? v[0] : "" }
export function argument(v: unknown): number { return Array.isArray(v) ? sized(v[0]) : 0 }
export function named(v: unknown): string { if (!Array.isArray(v)) return ""; const x = v[0]; return x }
export function kept(v: unknown): readonly string[] { return Array.isArray(v) ? v.filter((x) => x !== null) : [] }
