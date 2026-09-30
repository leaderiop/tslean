// T-P2-48 review: the spellings of one code unit sequence the source can use
// (a braced code-point escape of a lone surrogate, an escape pair vs the raw
// astral character, a line continuation, a hex escape), a literal type
// declared in another file, declaration merging, a no-substitution template
// literal type, and declaration names holding `ᵤ` or escape-looking text.
import type { Mark } from "./input.ts"

export type Braced = "\u{D800}" | "\u{DC00}" | "x"
export const bracedOf = (n: number): Braced => (n === 0 ? "\u{D800}" : n === 1 ? "\u{DC00}" : "x")
export const bracedEq = (n: number, s: string): boolean => bracedOf(n) === s

export type Paired = "😀" | "\uDE00\uD83D" | "q"
export const pairedOf = (n: number): Paired => (n === 0 ? "😀" : n === 1 ? "\uDE00\uD83D" : "q")
export const pairedEq = (n: number, s: string): boolean => pairedOf(n) === s

export type Continued = "\uD806\
" | "\xFF\uDB00" | "c"
export const continuedOf = (n: number): Continued => (n === 0 ? "\uD806\
" : n === 1 ? "\xFF\uDB00" : "c")
export const continuedEq = (n: number, s: string): boolean => continuedOf(n) === s

// Members recovered from the literals of ANOTHER file (input.ts's `Mark`).
export type Near = Mark | "\uDC05"
export const nearOf = (n: number): Near => (n === 0 ? "\uD800" : n === 1 ? "\uDC05" : "\uDC00")
export const nearEq = (n: number, s: string): boolean => nearOf(n) === s

export type Templated = `\uD808` | `m`
export const templatedOf = (n: number): Templated => (n === 0 ? `\uD808` : `m`)
export const templatedEq = (n: number, s: string): boolean => templatedOf(n) === s

// Declaration merging: the two blocks' same-image names stay apart.
export interface Merged { readonly "\uD809": number }
export interface Merged { readonly "\uDC09": number; readonly w: number }
export const mergedW = (n: number): number => {
  const m: Merged = { "\uD809": 1, "\uDC09": 2, w: n }
  return m.w
}

// Lean declaration names: `ᵤ` itself is escaped, so `ᵤ0041` is not `A`.
export interface ᵤ0041 { readonly p: number }
export interface A { readonly p: string }
export interface Aᵤ0042 { readonly p: boolean }
export interface AB { readonly p: number; readonly r: number }
const pickU = (a: ᵤ0041): number => a.p
const pickA = (a: A): string => a.p
const pickAu = (a: Aᵤ0042): boolean => a.p
const pickAB = (a: AB): number => a.r
export const namesU = (n: number): number => pickU({ p: n })
export const namesA = (n: number): number => pickA({ p: "ab" }).length + n
export const namesAu = (n: number): boolean => pickAu({ p: n > 0 })
export const namesAB = (n: number): number => pickAB({ p: 1, r: n })
