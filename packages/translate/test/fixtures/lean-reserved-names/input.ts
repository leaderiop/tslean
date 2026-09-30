// T-P2-46: names spelled like Lean tokens, or holding letters Lean's
// tokenizer does not accept, as record fields, a record-building function and
// a bigint concatenation. The generated rows (every identifier-like token of
// the toolchain, a Unicode sample, each as a module function, a parameter and
// a local) are built by lean-reserved-names.test.ts itself.
export type Knobs = {
  readonly mut: number
  readonly Type: number
  readonly λ: number
  readonly nоne: number
  readonly ｎｏｎｅ: number
  readonly "with space": number
  readonly "a»b": number
}
export const sumKnobs = (k: Knobs): number => k.mut + k.Type + k.λ + k.nоne + k.ｎｏｎｅ
export const makeKnobs = (n: number): Knobs => ({ mut: n, Type: n + 1, λ: n + 2, nоne: n + 3, ｎｏｎｅ: n + 4, "with space": n + 5, "a»b": n + 6 })
export const bigConcat = (b: bigint): string => "b=" + b
export const unless = (sorry: number): number => {
  const nomatch = sorry * 2
  const Σ = nomatch + 1
  return Σ
}
