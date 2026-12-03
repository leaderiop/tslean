// T-BLT-34: valid TypeScript that translated but Lean rejected (C03.41). Each function is a row of
// `nested-option.test.ts` ("the option shapes Lean rejected"), run in Node and as a `#guard` on the emitted Lean.

// `??` with an option right operand: the result is an option, `xs[i]` when present, else `d`
export function nullishUndef(xs: number[], i: number, d: number | undefined): number | undefined {
  return xs[i] ?? d
}
export function nullishChain(o: { readonly xs: number[] } | undefined, i: number, d: number | undefined): number | undefined {
  return o?.xs[i] ?? d
}
// over an array of optionals the left read is already joined (T-BLT-15): an element `undefined` takes `d`
export function nullishOpt(ys: (number | undefined)[], i: number, d: number | undefined): number | undefined {
  return ys[i] ?? d
}
// control: a non-option right operand keeps `Logic.nullish`
export function nullishNum(xs: number[], i: number, d: number): number {
  return xs[i] ?? d
}
// the right operand is lazy: `x + 0.5 > 1` is a model fault in Lean (an erased fraction compared with an integer)
export function nullishLazy(xs: number[], i: number, x: number): number | undefined {
  return xs[i] ?? (x + 0.5 > 1 ? 1 : undefined)
}

// `reduce` with an option accumulator: the callback's result is the accumulator's type
export function reduceOpt(xs: number[]): number | undefined {
  return xs.reduce<number | undefined>((a, x) => x ?? a, undefined)
}
export function reduceOptInit(xs: number[], d: number): number | undefined {
  return xs.reduce<number | undefined>((a, x) => x ?? a, d)
}
// control: a non-option accumulator
export function reduceNum(xs: number[]): number {
  return xs.reduce<number>((a, x) => a + x, 0)
}
// the accumulator unchanged on a miss
export function reduceKeep(xs: number[]): number | undefined {
  return xs.reduce<number | undefined>((a, x) => (x > 1 ? x : a), undefined)
}

// `filter` with a type predicate: the result elements are the present values, in order
export function filterDefined(ys: (number | undefined)[]): number[] {
  return ys.filter((x) => x !== undefined)
}
export function filterExplicit(ys: (number | undefined)[]): number[] {
  return ys.filter((x): x is number => x !== undefined)
}
// a lying explicit predicate: Node returns `[undefined]` for `[undefined]`, Lean must fail the model
export function filterLie(ys: (number | undefined)[]): number[] {
  return ys.filter((x): x is number => x !== 3)
}
// control: no predicate, the receiver's element type
export function filterPlain(ys: (number | undefined)[]): (number | undefined)[] {
  return ys.filter((x) => x !== 3)
}
// the callback runs once per element, in order: an element `1` (and only it) faults the model (`1 + 0.5 > 1`)
export function filterOrder(ys: (number | undefined)[]): number[] {
  return ys.filter((x): x is number => x !== undefined && (x === 1 ? x + 0.5 > 1 : true))
}

// the value of a right operand with bindings (`x > 1` binds): an absent left takes it, `x` or `undefined`
export function nullishBound(xs: number[], i: number, x: number): number | undefined {
  return xs[i] ?? (x > 1 ? x : undefined)
}
// `filter` with the index form of a type predicate
export function filterIdx(ys: (number | undefined)[]): number[] {
  return ys.filter((x, i): x is number => x !== undefined && i >= 0)
}
// a never-nullish left that is a narrowed option local (a parameter, a joined read): `a`, the right operand unreachable
export function nullishNarrow(a: number | undefined, d: number | undefined): number | undefined {
  if (a !== undefined) {
    return a ?? d
  }
  return 0
}
export function nullishNarrowRead(xs: number[], i: number, d: number | undefined): number | undefined {
  const a = xs[i]
  if (a !== undefined) {
    return a ?? d
  }
  return d
}
// a type-predicate `filter` under an optional chain: the chain's present value is the present payloads
export function chainFilter(o: { readonly ys: (number | undefined)[] } | undefined): number[] | undefined {
  return o?.ys.filter((x) => x !== undefined)
}
// T-BLT-37: a never-nullish left with a pure right operand at the left's type (`number`, `string`, a record) is `x`, the
// right operand unreachable (ECMA-262 §13.13.2); `Logic.nullish x (fun () => d)` has no `Nullish JsNum` instance
export function numNullish(x: number, d: number): number {
  return x ?? d
}
export function strNullish(s: string, d: string): string {
  return s ?? d
}
// a record left: the guard reads a field of the result (an emitted structure has no `DecidableEq`)
export function recNullish(p: { readonly a: number }, d: { readonly a: number }): number {
  return (p ?? d).a
}
