import { fieldOf, first, namedOf, taggedOf } from "./shared.ts"

// The types of `types.ts` declared again, with other names, the members and the variants in another order: TypeScript
// compares them by structure.
export type NumOrText = number | string
export interface Slot { readonly f: NumOrText }
export type Choice = { readonly k: "b" } | { readonly n: number; readonly k: "a" }
export interface Chosen { readonly t: Choice }
export type Other = { readonly k: "d" } | { readonly k: "c"; readonly n: number }

export function slots(n: number): number {
  const vs: readonly Slot[] = [{ f: "ab" }, { f: n }]
  return vs.map(fieldOf).reduce((a, b) => a + b, 0)
}
export function texts(n: number): number {
  const xs: readonly NumOrText[] = n > 1 ? [n] : ["abc"]
  return first(xs)
}
export function chosen(n: number): number {
  const vs: readonly Chosen[] = [{ t: { k: "a", n } }, { t: { k: "b" } }]
  return vs.map(taggedOf).reduce((a, b) => a + b, 0)
}
export function others(n: number): number {
  const hs: readonly { readonly h: Other }[] = [{ h: { k: "c", n } }, { h: { k: "d" } }]
  return hs.map(namedOf).reduce((a, b) => a + b, 0)
}
