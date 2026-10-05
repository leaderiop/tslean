// T-CHK-06 / T-P0-67: the positions where a fixed tuple reaches the translator and is REFUSED
// (audit rows 2, 4-spread, 6, 7, 9, 10, 11, 12), each with a located code.

export function dynamicIndex(p: readonly [number, number], i: number): number | undefined {
  return p[i]
}
export function spreadIntoTuple(p: readonly [number, string]): readonly [number, string, boolean] {
  return [...p, true]
}
export function homogeneousForOf(p: readonly [number, number]): number {
  let total = 0
  for (const x of p) total += x
  return total
}
export function heterogeneousForOf(p: readonly [number, string]): number {
  let n = 0
  for (const x of p) n += typeof x === "number" ? 1 : 2
  return n
}
export function tupleMap(p: readonly [number, number]): readonly number[] {
  return p.map((x) => x + 1)
}
export function tupleIncludes(p: readonly [number, number], x: number): boolean {
  return p.includes(x)
}
export function interiorWrite(p: [number, string], v: number): number {
  p[0] = v
  return p[0]
}
export function destructure(p: readonly [number, string]): number {
  const [a, _b] = p
  return a
}
export function tupleEq(p: readonly [number, string], q: readonly [number, string]): boolean {
  return p === q
}
export function mapForOf(m: Map<string, number>): number {
  let total = 0
  for (const e of m) total += e[1]
  return total
}
export function mapEntriesCall(m: Map<string, number>): number {
  let total = 0
  for (const e of m.entries()) total += e[1]
  return total
}
export function mapSpread(m: Map<string, number>): number {
  return [...m].length
}
export function mapArrayFrom(m: Map<string, number>): number {
  return Array.from(m).length
}

// Recursion through a tuple: the alias is a declaration, the tuple is behind a reference.
export type Chain = readonly [number, Chain | undefined]
export function chainHead(c: Chain): number {
  return c[0]
}
export function chainLength(c: Chain): number {
  return c.length
}

export function setOfTuples(s: Set<readonly [number, number]>): number {
  return s.size
}
export function tupleKeyedMap(m: Map<readonly [number, number], string>): number {
  return m.size
}
export function spreadTupleIntoArray(p: readonly [number, number]): readonly number[] {
  return [...p]
}
export function tupleToArrayParam(p: readonly [number, number]): number {
  return total(p)
}
function total(xs: readonly number[]): number {
  return xs.length
}
export function tupleIsArrayIndexed(p: readonly [number, number]): number {
  return p.at(0) ?? 0
}
export function widenTuple(p: readonly [number, string]): readonly [number | undefined, string] {
  return p
}
export function concatStr(p: readonly [number, string]): string {
  return "x" + p
}
export function mathSpread(p: readonly [number, number]): number {
  return Math.max(...p)
}
export function tupleObjectSpread(p: readonly [number, string]): object {
  return { ...p }
}
export function optionalChainRead(p: readonly [number, string] | undefined): number | undefined {
  return p?.[0]
}
export function optionalChainLength(p: readonly [number, string] | undefined): number | undefined {
  return p?.length
}
export function tupleJoin(p: readonly [string, string]): string {
  return p.join(",")
}

// Tuples as ELEMENTS of arrays whose methods treat array arguments or elements specially.
export function concatTuple(xs: readonly (readonly [number, number])[], t: readonly [number, number]): number {
  return xs.concat(t).length
}
export function includesTuple(xs: readonly (readonly [number, number])[], t: readonly [number, number]): boolean {
  return xs.includes(t)
}
export function indexOfTuple(xs: readonly (readonly [number, number])[], t: readonly [number, number]): number {
  return xs.indexOf(t)
}
export function flatPairs(xs: readonly (readonly [number, number])[]): number {
  return xs.flat().length
}
export function sortPairs(xs: (readonly [number, number])[]): number {
  return xs.sort().length
}
export function findPair(xs: readonly (readonly [number, number])[], t: readonly [number, number]): number {
  const r = xs.find((x) => x === t)
  return r === undefined ? -1 : 1
}

// Rest parameters typed by a FIXED tuple: the parameter list is spread positionally, so a single tuple-typed
// parameter would be a different function.
export function restTuple(...a: [number, string]): number {
  return a[0]
}
export function callRestTuple(): number {
  return restTuple(1, "x")
}
export const lambdaRestTuple = (xs: number[]): number[] => xs.map((...a) => a.length)
export const localRestTuple = (n: number): number => {
  const f = (...a: [number, number]): number => a[0] + a[1]
  return f(n, 2)
}

// An optional-chain receiver whose tuple is behind `?.`: `undefined` when the receiver is absent, so the arity (a constant) and a
// member read would be a silent wrong value (the guard on an option receiver of the tuple `.length` / read cases).
export function optChainPairLength(r: { readonly pair: readonly [number, string] } | undefined): number | undefined {
  return r?.pair.length
}
export function optChainNestedLength(r: { readonly a: { readonly pair: readonly [number, string] } } | undefined): number | undefined {
  return r?.a.pair.length
}
export function optChainIndexLength(r: readonly { readonly pair: readonly [number, string] }[] | undefined): number | undefined {
  return r?.[0]?.pair.length
}
export function optChainPairRead(r: { readonly pair: readonly [number, string] } | undefined): number | undefined {
  return r?.pair[0]
}
