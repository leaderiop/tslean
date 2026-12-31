// T-P6-110 (D-30, spec 007 R-External): a value handed to a function whose body the declaration does not show. `shown*`:
// the program shows every function that can reach the parameter. `supplied*`: it comes from the caller of an export.
// `refused*`: neither.
export interface Box {
  v: number
}
export interface Part {
  readonly name: string
  readonly value: string
}

// ---- 1. a private function: the bodies its calls hand it decide -------------------------------------------------------------
// The shape of tempo's `calendarDiff`: two parameters, a loop, functions of the module.
function shownDates(current: Date, target: Date, diffUnit: (a: Date, b: Date) => number, addUnit: (d: Date, n: number) => Date): number {
  let amount = diffUnit(current, target)
  let next = addUnit(current, -amount)
  while (amount > 0 && next < target) {
    amount--
    next = addUnit(current, -amount)
  }
  return amount
}
const days = (a: Date, b: Date): number => Math.trunc((a.getTime() - b.getTime()) / 86400000)
const hours = (a: Date, b: Date): number => Math.trunc((a.getTime() - b.getTime()) / 3600000)
const later = (d: Date, n: number): Date => new Date(d.getTime() + n * 86400000)
export function callsShownDates(a: Date, b: Date): number {
  return shownDates(a, b, days, later) + shownDates(a, b, hours, (d, n) => new Date(d.getTime() + n * 3600000))
}

const read = (b: Box): number => b.v
// Handed on, through a second private function, a choice, and a call of itself.
function shownInner(b: Box, f: (b: Box) => number): number {
  return f(b)
}
function shownOuter(b: Box, f: (b: Box) => number, n: number): number {
  return n > 0 ? shownOuter(b, f, n - 1) : shownInner(b, f)
}
export function callsShownOuter(b: Box, c: boolean): number {
  return shownOuter(b, c ? read : (x) => x.v + 1, 2)
}
const shownArrow = (b: Box, f?: (b: Box) => number): number => (f === undefined ? b.v : f(b))
export function callsShownArrow(b: Box): number {
  return shownArrow(b) + shownArrow(b, read)
}

// A default value: `def` reads a function of the module, `refusedDefault` one out of an array.
function shownDefault(b: Box, f: (b: Box) => number = read): number {
  return f(b)
}
export function callsShownDefault(b: Box): number {
  return shownDefault(b) + shownDefault(b, (x) => x.v)
}
const table: readonly ((b: Box) => number)[] = [read]
function refusedDefault(b: Box, f: (b: Box) => number = table[0]!): number {
  return f(b)
}
export function callsRefusedDefault(b: Box): number {
  return refusedDefault(b, read)
}

// Hands on what its own caller supplied: the reliance is at the call in the private function.
function suppliedInner(b: Box, f: (b: Box) => number): number {
  return f(b) + b.v
}
export function callsSuppliedInner(b: Box, f: (b: Box) => number): number {
  return suppliedInner(b, f) + suppliedInner(b, read)
}

// The module text holds a function that writes, in a call the front refuses: the program does not show it.
function refusedWriter(b: Box, f: (b: Box) => number): number {
  return f(b) + b.v
}
export function handsReader(b: Box): number {
  return refusedWriter(b, read)
}
export function handsWriter(b: Box): number {
  return refusedWriter(b, (x) => {
    x.v = 2
    return 0
  })
}
// One that keeps what it is handed, and writes it later.
const kept: Box[] = []
function keep(b: Box): number {
  return kept.push(b)
}
export function writeKept(): void {
  for (const b of kept) b.v = 2
}
function refusedKeeper(b: Box, f: (b: Box) => number): number {
  return f(b) + b.v
}
export function handsNoKeeper(b: Box): number {
  return refusedKeeper(b, read)
}
export function handsKeeper(b: Box): number {
  const n = refusedKeeper(b, keep)
  writeKept()
  return n + b.v
}
// Used as a value: its callers are not only the calls that name it.
function refusedAsValue(b: Box, f: (b: Box) => number): number {
  return f(b)
}
export function namesAsValue(b: Box): number {
  const g = refusedAsValue
  return g(b, read) + refusedAsValue(b, read)
}
// An instance of a generic is not judged by its calls.
function refusedGeneric<T>(x: T, f: (x: T) => number): number {
  return f(x)
}
export function callsGeneric(b: Box): number {
  return refusedGeneric(b, read)
}
// Handed a function read out of an array: nothing says where that one is from.
function refusedElementInner(b: Box, f: (b: Box) => number): number {
  return f(b)
}
export function handsElement(b: Box, fs: readonly ((b: Box) => number)[]): number {
  return fs.length === 0 ? 0 : refusedElementInner(b, fs[0]!)
}
// A field of a record a private function is handed.
function refusedPrivateField(b: Box, o: { readonly f: (b: Box) => number }): number {
  return [b].map(o.f).length
}
export function callsPrivateField(b: Box): number {
  return refusedPrivateField(b, { f: read })
}
// Called in two constants whose locals share a name: the second `g` is not the first, and is the result of a call.
const choose = (n: number): ((b: Box) => number) => (n > 0 ? read : (b) => b.v + 1)
const handsRead = [1, 2].map((n) => {
  const g = read
  return refusedByConstants({ v: n }, g)
})
const handsAnswer = [1, 2].map((n) => {
  const g = choose(n)
  return refusedByConstants({ v: n }, g)
})
export const readsConstants = (): number => handsRead.length + handsAnswer.length
function refusedByConstants(b: Box, f: (b: Box) => number): number {
  return f(b) + b.v
}
// Never called: no function reaches it, and the program shows none.
function refusedNeverCalled(b: Box, f: (b: Box) => number): number {
  return f(b)
}

// ---- 2. an exported function: its caller supplies the function --------------------------------------------------------------
export function suppliedCall(b: Box, f: (b: Box) => void): number {
  f(b)
  return b.v
}
export function suppliedDate(d: Date, f: (d: Date) => number): number {
  return f(d) + d.getTime()
}
export function suppliedFilter(ps: readonly Part[], f: (p: Part) => boolean): string {
  return ps.filter(f).map((p) => p.value).join("")
}
// The shapes of tempo's `format`: a fallback, a `const`, a fresh array, a call in a lambda.
export function suppliedFallback(ps: readonly Part[], f?: (p: Part) => boolean): string {
  return ps.filter(f ?? (() => true)).map((p) => p.value).join("")
}
export function suppliedConst(ps: readonly Part[], f?: (p: Part) => boolean): number {
  const g = f ?? (() => true)
  return ps.filter(g).length
}
export function suppliedLambda(ps: readonly Part[], f?: (p: Part) => boolean): number {
  return ps.filter((p) => f === undefined || f(p)).length
}
const make = (s: string): Part[] => [{ name: "literal", value: s }]
export function suppliedFresh(s: string, f: (p: Part) => boolean): string {
  return make(s).filter(f).map((p) => p.value).join("")
}
export interface Options {
  readonly parts: readonly Part[]
  readonly filter: (p: Part) => boolean
}
export function suppliedField(o: Options): number {
  return o.parts.filter(o.filter).length
}
export function suppliedPattern(o: Options): number {
  const { parts, filter } = o
  return parts.filter(filter).length
}
export function suppliedDefault(b: Box, f: (b: Box) => number = read): number {
  return f(b)
}
export function suppliedReassigned(b: Box, f: (b: Box) => number, c: boolean): number {
  if (c) f = read
  return f(b)
}
function suppliedByList(b: Box, f: (b: Box) => number): number {
  return f(b) + b.v
}
export { suppliedByList }
export default function suppliedAsDefault(b: Box, f: (b: Box) => number): number {
  return f(b)
}
export function suppliedDeep(b: Box, o: { readonly inner?: { readonly f: (b: Box) => number } }): number {
  const { inner } = o
  return inner === undefined ? 0 : [b].map(inner.f).length
}
// Two calls, one of which hands over nothing that can be written.
export function suppliedOnce(b: Box, f: (b: Box) => number, g: (n: number) => number): number {
  return f(b) + g(b.v)
}

// ---- 3. a function value from anywhere else ---------------------------------------------------------------------------------
export function refusedElement(b: Box, fs: readonly ((b: Box) => number)[]): number {
  return fs.map((f) => f(b)).length
}
export function refusedAnswer(b: Box, mk: () => (b: Box) => number): number {
  const f = mk()
  return f(b)
}
// One arm of a choice is enough.
export function refusedThen(b: Box, c: boolean, fs: readonly ((b: Box) => number)[]): number {
  const g = c ? fs[0]! : read
  return g(b)
}
export function refusedElse(b: Box, c: boolean, fs: readonly ((b: Box) => number)[]): number {
  const g = c ? read : fs[0]!
  return g(b)
}
// The parameter keeps its name: the lambda's own `f` is another one.
export function refusedShadow(b: Box, f: (b: Box) => number): number {
  return [read].map((f) => f(b)).length + f(b)
}
// A field of a record the caller did not supply.
export function refusedLocalField(b: Box, mk: () => { readonly f: (b: Box) => number }): number {
  const o = mk()
  return [b].map(o.f).length
}
export function refusedReassignedRecord(b: Box, o: { readonly f: (b: Box) => number }, mk: () => { readonly f: (b: Box) => number }): number {
  o = mk()
  return [b].map(o.f).length
}
export function refusedReassigned(b: Box, f: (b: Box) => number, fs: readonly ((b: Box) => number)[]): number {
  if (fs.length > 0) f = fs[0]!
  return f(b)
}
type PartTest = (p: Part) => boolean
export function suppliedNamed(ps: readonly Part[], f: PartTest): number {
  return ps.filter(f).length
}
export function suppliedPerhaps(ps: readonly Part[], f?: (p: Part) => boolean): number {
  // @ts-expect-error -- it may be `undefined`; where it is there, it is called (T-P6-740)
  return ps.filter(f).length
}
