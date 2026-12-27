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
type LL = { readonly a?: number; readonly e?: string | undefined }
type E = { readonly a: number } | { readonly e: string }
function isE(x: LL): x is E { return x.a !== 5 }
function hasE(u: E): boolean { return "e" in u }
export function hasEsaid(): boolean { const x: LL = { a: 0, e: undefined }; return isE(x) ? hasE(x) : false }
export function hasEsaidGiven(): boolean { const x: LL = { a: 0, e: "s" }; return isE(x) ? hasE(x) : false }
export function hasEfiltered(): number { const xs: readonly LL[] = [{ a: 0, e: undefined }]; let n = 0; for (const u of xs.filter(isE)) if (hasE(u)) n = n + 1; return n }
export function hasEfound(): boolean { const xs: readonly LL[] = [{ a: 0, e: undefined }]; const u = xs.find(isE); return u !== undefined && hasE(u) }
type G = { readonly a: number } | { readonly g: string }
type Exact = { readonly a: number; readonly g?: string }
export function hasGexact(): boolean { const w: Exact = { a: 0, g: "s" }; const u: G = w; return "g" in u }
export function hasGmissing(): boolean { const w: Exact = { a: 0 }; const u: G = w; return "g" in u }
type H = { readonly a: number } | { readonly h: string }
type LooseH = { readonly a: number; readonly h?: string | undefined }
type ExactH = { readonly a: number; readonly h?: string }
function isExactH(x: LooseH): x is ExactH { return x.a === 0 }
export function hasHsaid(): boolean { const w: LooseH = { a: 0, h: undefined }; if (!isExactH(w)) return false; const u: H = w; return "h" in u }
