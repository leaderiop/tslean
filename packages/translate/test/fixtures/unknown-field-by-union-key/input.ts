// T-P6-224: reads by a key of a union of the literal's own keys, of fields declared `unknown`, all of them or one.
export type K = "a" | "b"
interface H { readonly a: unknown; readonly b: unknown }
/** One field is no `unknown` value, and it may be absent. */
interface M { readonly a: unknown; readonly b: string | undefined }

export const show = (v: unknown): string => (v === null ? "null" : Array.isArray(v) ? `list ${v.length}` : typeof v === "string" ? v : typeof v)

// --- every field is `unknown` -------------------------------------------------------------------------------------------
export function whole(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] }
export function passed(k: K, v: unknown): string { const t: H = { a: 2, b: v }; return show(t[k]) }
export function bound(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; const x = t[k]; return show(x) }
export function kind(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; return typeof t[k] }
export function text(k: K, v: unknown): string { const t: H = { a: v, b: "b" }; return typeof t[k] === "string" ? t[k] : "no" }
export function double(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return typeof t[k] === "number" ? t[k] * 2 : -1 }
export function flag(k: K, v: unknown): boolean { const t: H = { a: v, b: true }; return typeof t[k] === "boolean" ? t[k] : false }
export function notUndefined(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== undefined ? t[k] : "absent" }
export function notNull(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== null ? t[k] : "is null" }
export function neither(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] !== null && t[k] !== undefined ? t[k] : "nil" }
export function isUndefined(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] === undefined ? t[k] : "present" }
export function isNull(k: K, v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] === null ? t[k] : "not null" }
export function size(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].length : -1 }
export function mapped(k: K, v: unknown): string[] { const t: H = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
export function looped(k: K, v: unknown): number {
  const t: H = { a: v, b: 2 }
  let n = 0
  if (Array.isArray(t[k])) for (const x of t[k]) if (typeof x === "string") n = n + 1
  return n
}
export function values(k: K, v: unknown): string[] { const t: H = { a: v, b: 2 }; return typeof t[k] === "object" && t[k] !== null ? Object.values(t[k]).map((x) => typeof x) : [] }
export function afterReturn(k: K, v: unknown): string { const t: H = { a: v, b: 2 }; if (typeof t[k] !== "string") return "no"; return t[k] }
export function inferred(k: K, v: unknown): string { const t = { a: v, b: 2 }; return show(t[k]) }
export function byNumber(k: 0 | 1, v: unknown): unknown { const t: { readonly 0: unknown; readonly 1: unknown } = { 0: v, 1: 2 }; return t[k] !== undefined ? t[k] : "absent" }
export function oneKey(k: "a", v: unknown): unknown { const t: H = { a: v, b: 2 }; return t[k] }

// --- one field is not -----------------------------------------------------------------------------------------------------
export function mixedWhole(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] }
export function mixedKind(k: K, v: unknown, s: string | undefined): string { const t: M = { a: v, b: s }; return typeof t[k] }
export function mixedText(k: K, v: unknown, s: string | undefined): string { const t: M = { a: v, b: s }; return typeof t[k] === "string" ? t[k] : "no" }
export function mixedNumber(k: K, v: unknown, s: string | undefined): number { const t: M = { a: v, b: s }; return typeof t[k] === "number" ? t[k] : -1 }
export function mixedNotUndefined(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] !== undefined ? t[k] : "absent" }
export function mixedIsUndefined(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] === undefined ? t[k] : "present" }
export function mixedIsNull(k: K, v: unknown, s: string | undefined): unknown { const t: M = { a: v, b: s }; return t[k] === null ? t[k] : "not null" }
export function mixedSize(k: K, v: unknown, xs: readonly unknown[]): number { const t: { readonly a: unknown; readonly b: readonly unknown[] } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].length : -1 }
export function mixedMapped(k: K, v: unknown, xs: readonly unknown[]): string[] { const t: { readonly a: unknown; readonly b: readonly unknown[] } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
export function mixedOptionalSize(k: K, v: unknown, xs: readonly unknown[] | undefined): number { const t: { readonly a: unknown; readonly b: readonly unknown[] | undefined } = { a: v, b: xs }; return Array.isArray(t[k]) ? t[k].length : -1 }

// --- the fields hold `unknown` values, or none ----------------------------------------------------------------------------
export function lists(k: K, xs: readonly unknown[]): number { const t: { readonly a: readonly unknown[]; readonly b: readonly unknown[] } = { a: xs, b: [] }; return t[k].length }
export function pickKind(k: K, s: string | undefined): string { const t: { readonly a: string | undefined; readonly b: number } = { a: s, b: 1 }; return typeof t[k] === "string" ? t[k] : "no" }
export function pickPresent(k: K, s: string | undefined): string { const t: { readonly a: string | undefined; readonly b: string } = { a: s, b: "b" }; return t[k] !== undefined ? t[k] : "no" }
export function pickMember(k: K, s: string | number): number { const t: { readonly a: string | number; readonly b: boolean } = { a: s, b: true }; return typeof t[k] === "number" ? t[k] : -1 }
export function pickChain(k: K, s: string | undefined): string | undefined { const t = { a: s, b: "b" } as { readonly a: string | undefined; readonly b: string } | undefined; return t?.[k] }

// --- a predicate that lies lets a key through that the literal does not have, or that its type does not name -------------
export const isKey = (s: string): s is K => s.length > 0
export function lie(s: string, v: unknown): unknown { const t: H = { a: v, b: 2 }; return isKey(s) ? t[s] : "no key" }
export function lieUndefined(s: string, v: unknown): unknown { const t: H = { a: v, b: 2 }; if (!isKey(s)) return 0; return t[s] === undefined ? t[s] : 1 }
export function lieMixed(s: string, v: unknown): unknown { const t: M = { a: v, b: "b" }; return isKey(s) ? t[s] : "no key" }
