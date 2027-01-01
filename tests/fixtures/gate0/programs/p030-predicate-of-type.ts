// what the program asks of a value instead of its type
type V = string | number | boolean | null | undefined | readonly number[] | { readonly a: number }
export function kind(v: V): string { return typeof v }
export function nullish(v: V): boolean { return v == null }
export function truthy(v: V): boolean { return v ? true : false }
export function list(v: V): boolean { return Array.isArray(v) }
export function size(v: V): number { if (typeof v === "string") return v.length; if (typeof v === "object" && v !== null && "a" in v) return v.a; if (Array.isArray(v)) return v.length; return -1 }
export function size2(v: V): number { if (typeof v === "object") { if (v === null) return 0; if ("length" in v) return v.length; return v.a } return -1 }
export function not(v: string | number): boolean { return !v }
export function and(a: string, b: number): string | number { return a && b }
export function or(a: string, b: number): string | number { return a || b }
