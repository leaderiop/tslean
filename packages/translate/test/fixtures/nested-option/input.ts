// T-BLT-15: an array of optionals. `undefined` is ONE value in JavaScript, so an element `undefined` and an index out of
// range are the same thing, and `xs[i]` over `(W | undefined)[]` is `Option W` in Lean (never `Option (Option W)`).
// Every function is run in Node and the emitted Lean in the real compiler; the two must agree.

export interface Rec {
  readonly a: number
}

// ---- the bracket read ---------------------------------------------------------------------------------------------

export function pick(xs: (Rec | undefined)[], i: number): number | undefined {
  return xs[i]?.a
}

export function plain(xs: (number | undefined)[], i: number): number | undefined {
  return xs[i]
}

export function orZero(xs: (number | undefined)[], i: number): number {
  return xs[i] ?? 0
}

// the control: the same shapes over a non-optional element
export function plainNum(xs: number[], i: number): number | undefined {
  return xs[i]
}

export function orZeroNum(xs: number[], i: number): number {
  return xs[i] ?? 0
}

// SILENT-WRONG before this task (the outer `isNone` of `Option (Option number)`): an element `undefined` read as present
export function isUndef(xs: (number | undefined)[], i: number): boolean {
  const x = xs[i]
  return x === undefined
}

export function isUndefDirect(xs: (number | undefined)[], i: number): boolean {
  return xs[i] === undefined
}

export function isDefDirect(xs: (number | undefined)[], i: number): boolean {
  return xs[i] !== undefined
}

export function narrowed(xs: (number | undefined)[], i: number): number {
  const x = xs[i]
  if (x !== undefined) return x + 1
  return -1
}

export function narrowedDirect(xs: (number | undefined)[]): number {
  if (xs[0] !== undefined) return xs[0] + 1
  return -1
}

export function pair(xs: (number | undefined)[], i: number): [number | undefined, number | undefined] {
  return [xs[i], xs[0]]
}

export function pairIsUndef(xs: (number | undefined)[], i: number): [boolean, boolean] {
  const a = xs[i]
  const b = xs[0]
  return [a === undefined, b === undefined]
}

export function strings(xs: (string | undefined)[], i: number): string {
  const x = xs[i]
  return x === undefined ? "none" : x
}

// only the IMMEDIATE element option is joined: an array of arrays of optionals is one option level
export function nestedLists(xs: (number | undefined)[][], i: number, j: number): number | undefined {
  return xs[i]?.[j]
}

export function nestedListsLen(xs: (number | undefined)[][], i: number): number {
  return xs[i]?.length ?? -1
}

// ---- the chain whose receiver is an element read -------------------------------------------------------------------

export function firstOf(xs: (number[] | undefined)[], i: number): number | undefined {
  return xs[i]?.[0]
}

export function chainLen(xs: (number[] | undefined)[], i: number): number {
  return xs[i]?.length ?? 0
}

export function chainLenRaw(xs: (number[] | undefined)[], i: number): number | undefined {
  return xs[i]?.length
}

// an index read THROUGH a chain over an array of optionals: `o?.a[i]`
export interface Holder {
  readonly a: (number | undefined)[]
}

export function throughChain(o: Holder | undefined, i: number): number | undefined {
  return o?.a[i]
}

export function throughChainIsUndef(o: Holder | undefined, i: number): boolean {
  return o?.a[i] === undefined
}

// the index has its own (fallible) bindings, so the read is matched inside the `some` branch
export function throughChainComputed(o: Holder | undefined, i: number): number | undefined {
  return o?.a[i + 1]
}

export function throughChainComputedIsUndef(o: Holder | undefined, i: number): boolean {
  return o?.a[i + 1] === undefined
}

// ---- `.at()` over an array of optionals (T-BLT-14 refused the form; this task lifts the refusal) -----------------------

export function atPlain(xs: (number | undefined)[], i: number): number | undefined {
  return xs.at(i)
}

export function atLast(xs: (number | undefined)[]): number | undefined {
  return xs.at(-1)
}

export function atOr(xs: (number | undefined)[], i: number): number {
  return xs.at(i) ?? 0
}

export function atIsUndef(xs: (number | undefined)[], i: number): boolean {
  return xs.at(i) === undefined
}

export function atConstIsUndef(xs: (number | undefined)[], i: number): boolean {
  const x = xs.at(i)
  return x === undefined
}

export function atNarrowed(xs: (number | undefined)[], i: number): number {
  const x = xs.at(i)
  if (x !== undefined) return x + 1
  return -1
}

export function atPair(xs: (number | undefined)[], i: number): [number | undefined, number | undefined] {
  return [xs[i], xs.at(i)]
}

export function atRecord(xs: (Rec | undefined)[], i: number): number | undefined {
  return xs.at(i)?.a
}

export function atStrings(xs: (string | undefined)[], i: number): string {
  return xs.at(i) ?? "none"
}

// the control: a non-optional element
export function atPlainNum(xs: number[], i: number): boolean {
  return xs.at(i) === undefined
}

// ---- the other element readers -----------------------------------------------------------------------------------

export function foundUndef(xs: (string | undefined)[]): string | undefined {
  return xs.find((x) => x === undefined)
}

export function foundB(xs: (string | undefined)[]): string | undefined {
  return xs.find((x) => x === "b")
}

export function foundIsUndef(xs: (string | undefined)[]): boolean {
  return xs.find((x) => x === "b") === undefined
}

export function foundOr(xs: (string | undefined)[]): string {
  const x = xs.find((s) => s === undefined || s === "b")
  return x === undefined ? "none" : x
}

export function foundIdx(xs: (string | undefined)[]): string | undefined {
  return xs.find((x, i) => x === undefined && i > 0)
}

export function foundNum(xs: number[]): boolean {
  return xs.find((x) => x > 5) === undefined
}

export function foundRecord(xs: (Rec | undefined)[]): number | undefined {
  return xs.find((x) => x === undefined || x.a > 5)?.a
}

// TypeScript infers the type predicate `x is string` here, so the call's type is `string | undefined` while the row returns
// the element option: the join is what makes the two agree
export function foundDefined(xs: (string | undefined)[]): string | undefined {
  return xs.find((x) => x !== undefined)
}

export function foundDefinedIsUndef(xs: (string | undefined)[]): boolean {
  return xs.find((x) => x !== undefined) === undefined
}

// ---- a readonly array of optionals is joined like an array (reviewer addition: the `readonly` flag of the array type)
export function roRead(xs: readonly (number | undefined)[], i: number): boolean {
  return xs[i] === undefined
}

export function roAt(xs: readonly (number | undefined)[], i: number): boolean {
  return xs.at(i) === undefined
}

export function roFind(xs: ReadonlyArray<string | undefined>): string {
  return xs.find((x) => x !== undefined && x !== "a") ?? "none"
}
