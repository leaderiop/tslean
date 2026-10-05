// T-CHK-06 / T-P0-67: the positions where a fixed tuple reaches the translator and is MODELLED
// (a tuple is the right-nested product `A × B × C` in Lean). Every function is run in Node by
// packages/translate/test/tuples.test.ts and its result compared with the emitted Lean's.
// The refused positions are in refused.ts.

export interface Box {
  readonly pair: readonly [number, string]
  readonly label: string
}

// 1. a read with a literal in-range index: the projection of the product
export function first(p: readonly [number, string]): number {
  return p[0]
}
export function second(p: readonly [number, string]): string {
  return p[1]
}
export function third(p: readonly [number, string, boolean]): boolean {
  return p[2]
}
export function middle(p: readonly [number, string, boolean, number]): string {
  return p[1]
}
export function last(p: readonly [number, string, boolean, number]): number {
  return p[3]
}
export function firstMutable(p: [number, string]): number {
  return p[0]
}
export function nestedInner(p: readonly [readonly [number, string], boolean]): string {
  return p[0][1]
}
export function nestedOuter(p: readonly [readonly [number, string], boolean]): boolean {
  return p[1]
}

// 3. `.length` is the constant arity
export function arity2(p: readonly [number, string]): number {
  return p.length
}
export function arity3(p: readonly [number, string, boolean]): number {
  return p.length
}
export function arity1(p: readonly [number]): number {
  return p.length
}

// 4. a tuple literal under a tuple contextual type
export function mkPair(a: number, b: string): [number, string] {
  return [a, b]
}
export function mkTriple(a: number, b: string, c: boolean): readonly [number, string, boolean] {
  return [a, b, c]
}
export function mkNested(a: number, b: string): readonly [readonly [number, string], boolean] {
  return [[a, b], a > 0]
}
export function mkSingle(a: number): readonly [number] {
  return [a]
}

// 5. a tuple parameter, result, local and record field
export function swap(p: readonly [number, string]): readonly [string, number] {
  const q: readonly [string, number] = [p[1], p[0]]
  return q
}
export function identityPair(p: readonly [number, string]): readonly [number, string] {
  return p
}
export function boxFirst(b: Box): number {
  return b.pair[0]
}
export function boxSecond(b: Box): string {
  return b.pair[1]
}
export function mkBox(a: number, s: string, label: string): Box {
  return { pair: [a, s], label }
}
export function withBoxPair(b: Box, p: readonly [number, string]): Box {
  return { ...b, pair: p }
}
export function listOfPairs(ps: readonly (readonly [number, string])[]): number {
  let total = 0
  for (const p of ps) total += p[0]
  return total
}
export function pairsToLabels(ps: readonly (readonly [number, string])[]): readonly string[] {
  return ps.map((p) => p[1])
}
export function pairsMake(xs: readonly number[]): readonly (readonly [number, number])[] {
  return xs.map((x) => [x, x + 1] as const)
}
export function optionalPair(p: readonly [number, string] | undefined): number {
  return p === undefined ? -1 : p[0]
}

// 8. Object.entries pairs read by e[0] / e[1]
//@ exact o
export function entrySum(o: { [k: string]: number }): number {
  let total = 0
  for (const e of Object.entries(o)) total += e[1]
  return total
}
//@ exact o
export function entryKeys(o: { [k: string]: number }): readonly string[] {
  return Object.entries(o).map((e) => e[0])
}

// 13. a thrown tuple, under the opaque error carrier
export function pairThrower(i: number): number {
  if (i > 100) throw [i, "big"] as const
  return i
}

// An alias of a tuple type
export type Pair = readonly [number, string]
export function aliasFirst(p: Pair): number {
  return p[0]
}
export function aliasLength(p: Pair): number {
  return p.length
}
export function mkAlias(a: number, b: string): Pair {
  return [a, b]
}

// Members that are options, records, and a tuple carried through a loop
export interface Point {
  readonly x: number
  readonly y: number
}
export function optElem(a: number, useIt: boolean): readonly [number | undefined, string] {
  return [useIt ? a : undefined, "x"]
}
export function readOptElem(p: readonly [number | undefined, string]): number {
  const v = p[0]
  return v === undefined ? -1 : v
}
export function readOptElemDirect(p: readonly [number | undefined, string]): number | undefined {
  return p[0]
}
export function recordMember(p: readonly [Point, string]): number {
  return p[0].x + p[0].y
}
export function mkRecordMember(a: number, b: number): readonly [Point, string] {
  return [{ x: a, y: b }, "pt"]
}
export function foldPairs(xs: readonly number[]): readonly [number, number] {
  let acc: readonly [number, number] = [0, 0]
  for (const x of xs) {
    acc = [acc[0] + x, acc[1] + 1]
  }
  return acc
}
export function lookupPair(m: Map<string, readonly [number, string]>, k: string): number {
  const e = m.get(k)
  return e === undefined ? -1 : e[0]
}
export function tupleTruthy(p: readonly [number, string]): number {
  return p ? p[0] : -1
}
export function tupleOrDefault(p: readonly [number, string] | undefined): readonly [number, string] {
  return p ?? [0, ""]
}
export function pairInLambda(a: number): number {
  const mk = (x: number): readonly [number, number] => [x, x + 1]
  const r = mk(a)
  return r[1]
}

// Lists of tuples: the list rows apply to the list, the members stay products
export function sliceOfPairs(xs: readonly (readonly [number, number])[]): number {
  return xs.slice(1).length
}
export function lengthOfPairs(xs: readonly (readonly [number, number])[]): number {
  return xs.length
}

// A read bound by `const`, inside a conditional and a logic operand (the kept-`Option` rule of an array read does not apply)
export function letRead(p: readonly [number, string]): string {
  const s = p[1]
  return s
}
export function condRead(p: readonly [number, number], b: boolean): number {
  return b ? p[0] : p[1]
}
export function logicRead(p: readonly [number, number]): boolean {
  return p[0] > 0 && p[1] > 0
}

// F1: a NARROWED read of an optional member (`r[0] === undefined ? … : r[0]`): the checker narrows the read, Lean's `Option`
// does not follow, so the projection is unwrapped like a narrowed local (never an ill-typed emission).
export function narrowOptFirst(r: readonly [number | undefined, string]): number {
  return r[0] === undefined ? -2 : r[0]
}
export function narrowOptSecond(r: readonly [string, number | undefined]): number {
  if (r[1] !== undefined) {
    return r[1]
  }
  return -3
}
export function narrowOptString(r: readonly [number, string | undefined]): number {
  if (r[1] === undefined) return 0
  return r[1].length
}
export function narrowOptRecord(r: readonly [number, Point | undefined]): number {
  if (r[1] === undefined) return 0
  return r[1].x + r[1].y
}
export function narrowOptTuple(r: readonly [number, readonly [number, string] | undefined]): number {
  if (r[1] === undefined) return 0
  return r[1][0]
}
export function narrowOptSingle(p: readonly [number | undefined]): number {
  return p[0] === undefined ? -2 : p[0]
}
export function narrowOptConst(r: readonly [number, number | undefined]): number {
  if (r[1] === undefined) return 0
  const k = r[1]
  return k + 1
}
export function narrowOptNested(r: readonly [number, readonly [number | undefined, string]]): number {
  return r[1][0] === undefined ? -2 : r[1][0]
}
export function narrowOptKept(r: readonly [number | undefined, string]): number | undefined {
  const k = r[0]
  if (k === undefined) return undefined
  return k + 1
}
export function narrowOptEq(r: readonly [number | undefined, number | undefined]): boolean {
  return r[0] === undefined && r[1] === undefined
}
// A read narrowed to `undefined` (the else branch of a guard) is read at a nil type: it must NOT be unwrapped (`getDM` of `none` fails)
export function narrowOptNilRead(r: readonly [number | undefined, string]): number {
  if (r[0] !== undefined) return 1
  const u = r[0]
  return u === undefined ? 5 : 6
}
export function narrowOptNilResult(r: readonly [number | undefined, string]): number | undefined {
  if (r[0] === undefined) return r[0]
  return 4
}

// F3: the members of a tuple literal are evaluated left to right (a member that throws decides which value is thrown)
export function throwNum(v: number): number {
  throw v
}
export function orderBoth(a: number, b: number): readonly [number, number] {
  return [throwNum(a), throwNum(b)]
}
export function orderCond(c: boolean, a: number, b: number): readonly [number, number] {
  return [c ? throwNum(a) : 0, throwNum(b)]
}
export function orderLater(c: boolean, a: number, b: number): readonly [number, number] {
  return [c ? 0 : throwNum(a), throwNum(b)]
}
export function orderTriple(a: number, b: number, c: number): readonly [number, number, number] {
  return [a + 1, throwNum(b), throwNum(c)]
}
