interface Rec { readonly a: number; readonly b?: string; readonly c: readonly (number | null)[]; readonly d: { readonly e: boolean } }
export function rec(r: Rec): string { return JSON.stringify(r) }
export function indent(r: Rec): string { return JSON.stringify(r, null, 2) }
export function text(s: string): string { return JSON.stringify(s) }
export function undef(x: { readonly a?: number | undefined; readonly b: readonly (number | undefined)[] }): string { return JSON.stringify(x) }
export function parsedKind(s: string): string { const v: unknown = JSON.parse(s); return v === null ? "null" : Array.isArray(v) ? "list" : typeof v }
export function parsedKeys(s: string): string { const v: unknown = JSON.parse(s); return typeof v === "object" && v !== null ? Object.keys(v).join("|") : "-" }
export function safe(s: string): string { try { const v: unknown = JSON.parse(s); return typeof v } catch (e) { return e instanceof SyntaxError ? "syntax" : "other" } }
export function round(s: string): string { try { return JSON.stringify(JSON.parse(s)) } catch { return "bad" } }
export function nested(s: string): string { const v: unknown = JSON.parse(s); if (typeof v === "object" && v !== null && "a" in v && typeof v.a === "number") return `a=${v.a}`; return "no" }
export function fn(): string { return JSON.stringify({ a: 1, f: () => 1, u: undefined }) }
export function big(): string { return JSON.stringify([1e21, 1e-7, -0, NaN, Infinity]) }
