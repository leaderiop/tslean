// T-P6-224: the reads by a union key that stay refused, as the read by a name is.
export type K = "a" | "b"
interface H { readonly a: unknown; readonly b: unknown }
const isNumbers = (v: unknown): v is number[] => true
const isTextOrNumber = (v: unknown): v is string | number => true
export function numbers(k: K, v: unknown): number[] { const t: H = { a: v, b: 2 }; return isNumbers(t[k]) ? t[k] : [] }
export function union(k: K, v: unknown): string | number { const t: H = { a: v, b: 2 }; return isTextOrNumber(t[k]) ? t[k] : 0 }
export function truthy(k: K, v: unknown): number { const t: H = { a: v, b: 2 }; return t[k] ? 1 : 0 }
export function any(k: K, v: any): number { const t: { readonly a: any; readonly b: unknown } = { a: v, b: 2 }; return Array.isArray(t[k]) ? t[k].length : 0 }
export function optional(k: K, v: unknown): unknown { const t: { readonly a?: unknown; readonly b: unknown } = { a: v, b: 2 }; return t[k] }
/** The checker types the read `any[] | (string & any[])`: no one kind of the carrier. */
export function mixedSize(k: K, v: unknown): number { const t: { readonly a: unknown; readonly b: string } = { a: v, b: "b" }; return Array.isArray(t[k]) ? t[k].length : 0 }
/** `any[] | string[]`: a list of texts beside the carrier's. */
export function mixedMapped(k: K, v: unknown): string[] { const t: { readonly a: unknown; readonly b: string[] } = { a: v, b: ["b"] }; return Array.isArray(t[k]) ? t[k].map((x) => typeof x) : [] }
