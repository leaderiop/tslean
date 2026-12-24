// T-P3-10: mutation the built-in table cannot see (spec 007 R-External, TSL-E309). Each `refused*`
// declaration hands a value that can hold a writable slot, and that another name can observe, to code
// whose body is not in the program; each `kept*` declaration is the safe variant. The test lists the
// expected finding of every declaration.
import { copyInto, counter, fill, fmt, keep, make, peek, show, sink, sinkArr, sinkCb, sinkNested, sinkRo } from "tsl-probe"
import type { Box, Counter, Gauge } from "tsl-probe"

// 1. Package externals (the default registry gives none of them a contract).
export function refusedPkgLocal(): number {
  const box = { v: 1 }
  sink(box)
  return box.v
}
export function refusedPkgParam(b: Box): number {
  sink(b)
  return b.v
}
export function refusedPkgArrayLocal(): number {
  const xs = [1]
  sinkArr(xs)
  return xs.length
}
export function refusedPkgReadonly(xs: readonly number[]): number {
  return sinkRo(xs)
}
export function refusedPkgField(o: { readonly box: Box }): number {
  sink(o.box)
  return o.box.v
}
export function refusedPkgFreshHoldingShared(xs: number[]): number {
  sinkNested([xs])
  return xs.length
}
// A package method hands the external its receiver (case 1's receiver operand).
export function refusedPkgReceiver(c: Counter): number {
  c.bump()
  return c.n
}
export function refusedPkgReceiverLocal(): number {
  const c = counter()
  c.bump()
  return c.n
}
// A fresh copy of numbers holds what `xs` holds, but nothing in it can be written: only the copy itself, which no one else holds.
export function keptPkgFreshCopy(xs: number[]): number {
  sinkArr([...xs])
  return xs.length
}
export function keptPkgFresh(): number {
  sink({ v: 1 })
  return 1
}
export function keptPkgPrimitive(n: number): string {
  return fmt(n, "a")
}
// A `typeofUnion` (T-P6-08, `string | number`) holds a primitive of one of its kinds: no writable slot.
export type SN = string | number
export function keptPkgTypeofUnion(v: SN): string {
  return show(v)
}
export function keptPkgCallback(): number {
  sinkCb((ys) => {
    ys.length
  })
  return 0
}
export function keptPkgResult(): number {
  return make().v
}

// 2. Function values whose body is not in the program. A `refused*` declaration whose function is a parameter is private
// and never called, so the program shows no function that reaches it; an exported one would be admitted under a reliance
// (D-30, `supplied-function-hand-off`).
function refusedFnParam(f: (xs: number[]) => void): number {
  const xs = [1]
  f(xs)
  return xs.length
}
function refusedFnParamReadonly(f: (xs: readonly number[]) => number): number {
  const xs = [1]
  return f(xs)
}
function refusedFnSharedArgument(b: Box, f: (b: Box) => void): number {
  f(b)
  return b.v
}
export function refusedFnLambdaParameter(xs: number[]): number {
  return [(ys: number[]) => ys.length].map((g) => g(xs))[0] ?? 0
}
export function refusedFnMutableLocal(xs: number[], other: (ys: number[]) => number): number {
  let g = (ys: number[]): number => ys.length
  g = other
  return g(xs)
}
// A choice of two lambdas: both bodies are in the program.
const chosen: (ys: number[]) => number = Math.sin(1) > 2 ? (ys) => ys.length : (ys) => ys.length + 1
export function keptFnModuleConstant(xs: number[]): number {
  return chosen(xs)
}
export function keptFnFresh(f: (xs: number[]) => number): number {
  return f([1, 2])
}
// The rest pack of a spread call is a fresh list of the numbers of `ys`.
export function keptFnFreshSpread(f: (...xs: number[]) => number, ys: number[]): number {
  return f(...ys) + ys.length
}
// A fresh copy whose elements are arrays `xss` also holds: the function value can write them.
function refusedFnFreshHoldingArrays(f: (xss: number[][]) => number, xss: number[][]): number {
  return f([...xss])
}
export function keptFnPrimitive(f: (n: number) => number): number {
  return f(1)
}
export function keptFnTypeofUnion(f: (x: SN) => number, v: SN): number {
  return f(v)
}
// The refusing sibling: a record holding an `SN` field holds a writable slot (the field itself).
export interface HoldsSN { sn: SN }
function refusedFnTypeofUnionRecord(f: (h: HoldsSN) => number, h: HoldsSN): number {
  return f(h) + (typeof h.sn === "number" ? h.sn : 0)
}
export function keptFnKnownLocal(xs: number[]): number {
  const g = (ys: number[]): number => ys.length
  return g(xs)
}
export const knownConstant = (ys: number[]): number => ys.length
export function keptFnKnownConstant(xs: number[]): number {
  return knownConstant(xs)
}
function helper(ys: number[]): number {
  return ys.length
}
export function keptFnKnownFunction(xs: number[]): number {
  const g = helper
  return g(xs) + helper(xs)
}

// 3. A built-in that calls a function value of unknown body with what its catalogue row says.
function refusedCbReceiver(xs: number[], f: (n: number) => number): number[] {
  return xs.map(f)
}
function refusedCbElements(xss: number[][], f: (xs: number[]) => void): number {
  xss.forEach(f)
  return xss.length
}
function refusedCbStatic(xss: number[][], f: (xs: number[]) => number): number[] {
  return Array.from(xss, f)
}
function refusedCbSeed(xs: number[], acc: { n: number }, f: (acc: { n: number }, x: number) => { n: number }): number {
  return xs.reduce(f, acc).n
}
export function keptCbComparator(xs: number[], cmp: (a: number, b: number) => number): number[] {
  return [...xs].sort(cmp)
}
export function keptCbLambda(xs: number[]): number[] {
  return xs.map((x) => x + 1)
}
export function keptCbKnownFunction(xss: number[][]): number[] {
  return xss.map(helper)
}
export function keptCbString(s: string, f: (m: string) => string): string {
  return s.replace("a", f)
}
export function keptCbFromString(s: string, f: (c: string) => number): number[] {
  return Array.from(s, f)
}
export function keptCbGroupBy(xs: readonly number[], f: (n: number, i: number) => string): number {
  return Map.groupBy(xs, f).size
}
function refusedCbGroupByRecords(xs: readonly Box[], f: (b: Box, i: number) => string): number {
  return Map.groupBy(xs, f).size
}

// 4. Contracted package externals (T-P3-17): the test's contracted registry gives `peek`, `fill`, `keep`, `copyInto`,
// `Gauge#read` and `Gauge#reset` a contract (`CONTRACTS` in the test); the default registry gives them none, so every
// `contract*` declaration that hands over a value another name reaches is refused there.
export function contractPeekParam(b: Box): number {
  return peek(b)
}
export function contractPeekLocal(): number {
  const box = { v: 1 }
  const n = peek(box)
  return n + box.v
}
export function contractFillParam(b: Box): number {
  fill(b, 2)
  return b.v
}
export function contractFillFresh(): number {
  fill({ v: 1 }, 2)
  return 1
}
export function contractKeepParam(b: Box): number {
  keep(b)
  return b.v
}
export function contractKeepFresh(): number {
  keep({ v: 1 })
  return 1
}
// `copyInto` modifies its second argument only: its first is read.
export function contractCopyIntoReadPlace(b: Box): number {
  copyInto(b, { v: 0 })
  return b.v
}
export function contractCopyIntoWrittenPlace(b: Box): number {
  copyInto({ v: 0 }, b)
  return b.v
}
export function contractReadReceiver(g: Gauge): number {
  return g.read()
}
export function contractResetReceiver(g: Gauge): number {
  g.reset()
  return g.n
}

// Non-ES receivers the lib reaches through DOM: each is refused upstream with a registered code
// (the decision of T-P3-10: refuse as unmodelled, no table row).
export function nonEsSearchParams(): string {
  const u = new URLSearchParams("a=1")
  u.append("b", "2")
  return u.toString()
}
export function nonEsSearchParamsParam(u: URLSearchParams): string {
  u.append("b", "2")
  return u.toString()
}
export function nonEsAbort(c: AbortController): boolean {
  c.abort()
  return c.signal.aborted
}
export function nonEsStructuredClone(b: Box): Box {
  return structuredClone(b)
}
export function nonEsStructuredCloneTransfer(buf: ArrayBuffer): ArrayBuffer {
  return structuredClone(buf, { transfer: [buf] })
}
