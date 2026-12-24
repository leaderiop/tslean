// T-FLOW-17: the shapes that are refused (a detached library method) or stay refused (a callee that is not a name).
export type Fn = (n: number) => number

// ---- detached library methods (refused), and shapes that stay refused ------------------------------------------------------------
export const detachedIndexOf = (xs: ReadonlyArray<number>): number => {
  const p = xs.indexOf
  return p(1)
}
export const detachedString = (s: string): string => {
  const m = s.toUpperCase
  return m()
}
export const detachedUnused = (xs: ReadonlyArray<number>): number => {
  const p = xs.indexOf
  return xs.length
}
export const memberCall = (o: { readonly g?: Fn }, n: number): number => (o.g === undefined ? -1 : o.g(n))
export const memberOptCall = (o: { readonly g?: Fn }, n: number): number | undefined => o.g?.(n)
export const chainOptCall = (o: { readonly a?: { readonly b?: Fn } }, n: number): number | undefined => o.a?.b?.(n)
export const mapGetCall = (m: ReadonlyMap<string, Fn>, n: number): number | undefined => m.get("k")?.(n)
export const detachedArgument = (xs: ReadonlyArray<number>, ys: ReadonlyArray<number>): ReadonlyArray<number> => ys.map(xs.indexOf)
export const detachedSet = (s: ReadonlySet<number>): boolean => {
  const h = s.has
  return h(1)
}
// What stays: a library member that is a property, and a method that is called.
export const lengthRead = (xs: ReadonlyArray<number>): number => xs.length
export const methodCall = (xs: ReadonlyArray<number>): number => xs.indexOf(1)
export const recordFieldValue = (o: { readonly g: Fn }, n: number): number => {
  const g = o.g
  return g(n)
}

// ---- R-External (T-P3-10, TSL-E309): an optional callee's body is not in the program, so it may write a record it is handed --
export interface Rec {
  readonly n: number
}
export interface Wide {
  readonly n: number
  readonly m: number
}
// Private and never called: nothing is known of `g`, so R-External refuses the hand-off (D-30).
const viaRecordShared = (g: ((r: Rec) => number) | undefined, w: Wide): number => (g === undefined ? -1 : g(w))
const optRecordShared = (g: ((r: Rec) => number) | undefined, w: Wide): number => g?.(w) ?? -1
