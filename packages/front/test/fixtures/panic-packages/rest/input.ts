// T-CHK-13 (T-CHK-18 amendment): an empty tuple rest (`...a: []`) and a union-of-tuples rest on an external, with siblings of every other rest shape.
// One function per call, so a refused call refuses only its own function.
import * as s from "tsl-shapes"
// T-CHK-47: a local alias named `Set` for the ES global `Map` (`new Set<string, number>()` constructs a Map): the constructor origin is the
// canonical symbol's name, never the alias's (a lost `canonicalSymbol` read would record `Set#constructor`).
import Set = globalThis.Map
import MapAlias = globalThis.Map

export function callEmptyRest(): void {
  s.emptyRest()
}
export function callUnionRest(): void {
  s.unionRest(1)
}
export function callTupleRest(): void {
  s.tupleRest(1, "x")
}
export function callLeadingTupleRest(): void {
  s.leadingThenTupleRest(true, 1, "x")
}
export function callArrayRest(): void {
  s.arrayRest(true, 1, 2)
}
export function callEmptyBrandedRest(): void {
  s.emptyBrandedRest()
}
export const restSibling = (n: number): number => n + 1

// call-flows: a function argument whose result is an array where the callback declares a record; a record parameter given an array.
export function callWithLength(): void {
  s.withLength(() => [1, 2])
}
export function callWithPair(): void {
  s.withPair((x) => void x.n)
}
export function callTakesLength(): void {
  s.takesLength([1, 2])
}
export function callOverloaded(): void {
  s.overloaded([1, 2])
}
export function callOverloaded2(): void {
  s.overloaded("x", 1)
}
export function callWithCallable(): void {
  s.withCallable(() => [1, 2])
}
export function callWithCallableOk(): void {
  s.withCallable(() => ({ length: 1 }))
}
export function callWithCallablePass(): void {
  s.withCallablePass((n) => void n.length)
}
export function callWithOverloads(): void {
  s.withOverloads(() => [1, 2])
}
export function callWithOverloadsOk(): void {
  s.withOverloads(() => ({ length: 1 }))
}
export function callWithAny(): void {
  s.withAny((x: number) => [x, 2])
}
export function callWithAnyOk(): void {
  s.withAny((x: number) => ({ length: x }))
}

// An ambient constant with an initializer used as a computed key and as a value: refused as a host constant, never lowered with its value.
export const hostKey = (v: number): { readonly n: number } => ({ [s.KEYLIT]: v })
export const hostNum = (v: number): number => v + s.NUMLIT
export const hostKey2 = (v: number): { readonly n: number } => ({ [s.KEYLIT2]: v })
export const hostNum2 = (v: number): number => v + s.NUMLIT2

// T-CHK-40: a record argument at an object parameter the mapper rejects (R8 walks it with `holdsNoRecord`); each is refused (the parameter
// holds a declared record), and a read of the walk lost without a panic would relate it vacuously and extract the call.
interface Len1 {
  readonly length: number
}
interface Holder {
  readonly inner: Len1
}
interface UnionHolder {
  readonly u: Len1
}
interface IndexHolder {
  readonly inner: { readonly [k: string]: Len1 }
}
interface CallHolder {
  readonly inner: () => Len1
}
export function callTakesHolder(h: Holder): void {
  s.takesHolder(h)
}
export function callTakesUnionHolder(h: UnionHolder): void {
  s.takesUnionHolder(h)
}
export function callTakesIndexHolder(h: IndexHolder): void {
  s.takesIndexHolder(h)
}
export function callTakesCallHolder(h: CallHolder): void {
  s.takesCallHolder(h)
}

// T-CHK-40: package qualifiers that are not values (the expr.ts:849 proof): a namespace, a nested namespace, a class.
export const nsCall = (n: number): number => s.NS.twice(n)
export const nsInnerCall = (n: number): number => s.NS.Inner.thrice(n)
export const classCall = (n: number): number => s.Maker.make(n)
// T-CHK-40: the argument split of R2 (an optional record into a union parameter the mapper refuses).
export function callTakesLenOrTag(h: Len1 | undefined): void {
  s.takesLenOrTag(h)
}
export function callTakesLenOrTagList(h: readonly number[] | undefined): void {
  s.takesLenOrTag(h)
}

// T-CHK-47: the rest shapes above (module.ts `externalParameters`).
export function callTupleOrArrayRest(): void {
  s.tupleOrArrayRest(1, 2)
}
export function callBrandedTupleOrArrayRest(): void {
  s.brandedTupleOrArrayRest(1, 2)
}
export function callTupleAndArrayRest(): void {
  s.tupleAndArrayRest(1, 2)
}
// T-CHK-47: an array where a tuple parameter the mapper refuses declares a record (refused TSL-E305 each).
export function callTakesLenAnyPair(): void {
  s.takesLenAnyPair([[1, 2], 1])
}
export function callTakesLenRest(): void {
  s.takesLenRest([[1, 2], 1])
}
export function callTakesOptLen(): void {
  s.takesOptLen([1, [1, 2]])
}
// T-CHK-47: external results (module.ts `signatureShape(signature).returnType`).
export const callIdOf = (n: number): number => s.idOf(n)
export const callMaybeTwice = (n: number): number | undefined => s.maybeTwice?.(n)
export const callOverNum = (n: string): string => s.overNum(n)
export const callLiteralOf = (): string => s.literalOf()
// T-CHK-47: callable object types (types.ts `callableShape` and `declaredInterfaceName`): an interface of another module with one call
// signature, and a call signature beside an index signature; each is refused TSL-E230.
export const applyNumFn = (f: s.NumFn): number => f(1)
// T-P6-148: a callable interface that is the package's default export (refused TSL-E230 too, by its identifier).
export const applyDefaultFn = (f: s.default): number => f(1)
export type CallIdx = { (n: number): number; readonly [k: string]: number }
export const applyCallIdx = (f: CallIdx): number => f(1)
// T-CHK-47: the ES `Map` constructed under a local alias named `Set`, and under another name.
export const mkSetNamed = (): ReadonlyMap<string, number> => new Set<string, number>()
export const mkMapAlias = (): ReadonlyMap<string, number> => new MapAlias<string, number>()
