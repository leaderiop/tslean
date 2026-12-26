// S3 (own key that holds undefined or null, at a union of records with no tag) and S4 (which optional field may hold it)
import { tick } from "./lib.ts"
type U = { readonly a: number } | { readonly b: string }
type V = { readonly a: number; readonly c?: string | undefined } | { readonly b: string }
type Three = { readonly a: number } | { readonly b: string } | { readonly c: string }
export function hasB(): boolean { const w = { a: 0, b: undefined }; const u: U = w; return "b" in u }
export function lenB(x: U): number { if ("b" in x) return x.b.length; return x.a }
export function lenBD(): number { const w = { a: 0, b: undefined }; return lenB(w) }
export function lenBp(w: { readonly a: number; readonly b: undefined }): number { return lenB(w) }
export function lenBpD(): number { return lenBp({ a: 0, b: undefined }) }
export function hasBnull(): boolean { const w = { a: 0, b: null }; const u: U = w; return "b" in u }
export function hasBlist(): number { const w = { a: 0, b: undefined }; const us: readonly U[] = [w]; let n = 0; for (const u of us) if ("b" in u) n = n + 1; return n }
export function hasBwide(k: boolean): boolean { const w: { readonly a: number; readonly b: string | undefined } = { a: 0, b: k ? "s" : undefined }; const u: U = w; return "b" in u }
export function hasBwideD(): boolean { return hasBwide(false) }
export function hasBcast(): string { const w = { a: 0, b: undefined }; const u: string | U = w as string | U; return typeof u === "string" ? "s" : "b" in u ? "b" : "a" }
export async function hasBwait(): Promise<boolean> { const w = { a: 0, b: undefined }; const u: U = w; await tick(); return "b" in u }
export function hasBtrue(): boolean { const u: U = { b: "s" }; return "b" in u }
export function hasBfalse(): boolean { const u: U = { a: 0 }; return "b" in u }
export function hasC(v: V): boolean { const t: Three = v; return "c" in t }
export function hasCgiven(): boolean { return hasC({ a: 0, c: "s" }) }
export function hasCmissing(): boolean { return hasC({ a: 0 }) }
