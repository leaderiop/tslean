// T-P2-47: string literals whose UTF-16 units are not all well-formed text
// (lone high/low surrogates) next to the characters that ARE text but are
// easy to mangle (U+FFFD itself, NUL, BOM, controls, astral characters as
// escapes and as source text, combining marks). Every row is compared with
// Node in the real Lean compiler (lone-surrogate-literals.test.ts).
export const eqHigh = (s: string): boolean => s === "\uD800"
export const eqLow = (s: string): boolean => s === "\uDC00"
export const eqFffd = (s: string): boolean => s === "�"
export const eqPairHalves = (): boolean => "\uD83D" + "\uDE00" === "\u{1F600}"
export const lenMixed = (): number => "\uD800x\uDC00".length
export const lenAstral = (): number => "\u{1D4B3}y".length
export const lenAstralSource = (): number => "𝒳y".length
export const concatHigh = (s: string): string => s + "\uDBFF"
export const reversedPair = (): string => "\uDE00\uD83D"
export const nul = (): string => "a\u0000b"
export const bom = (s: string): boolean => s === "﻿"
export const controls = (): string => "\b\f\v\u007f\u0085 \"\\"
export const combining = (s: string): boolean => s === "é"
export const switchLone = (s: string): number => {
  switch (s) {
    case "\uD800": return 1
    case "\uDC00": return 2
    case "�": return 3
    default: return 0
  }
}
export const throwLone = (n: number): number => {
  if (n > 0) throw "\uD800x"
  return n
}
export type Mark = "\uDBFF" | "ok"
export const markIs = (m: Mark): boolean => m === "\uDBFF"
export const markOf = (b: boolean): Mark => (b ? "\uDBFF" : "ok")
export type Shape = { readonly kind: "\uD801"; readonly a: number } | { readonly kind: "plain"; readonly b: number }
export const kindOf = (x: Shape): string => x.kind
export const isOdd = (x: Shape): boolean => x.kind === "\uD801"
export const hasKey = (s: ReadonlySet<string>): boolean => {
  const k: string = "\uD800"
  return s.has(k)
}
// A leading U+FEFF, which the checker API's decoder drops from node text.
export const bomLead = (): string => "﻿a"
export const bomAfterLone = (): string => "\uD800﻿"
export const template = (s: string): string => `﻿${s}\uDC00\u{1F600}`
