/** T-P6-426: what stays refused: an element that the operand gives is no value of the type its place demands, or the operand has no place. */
interface F { readonly n: number; readonly kids: readonly F[] }
interface A { readonly n: number }
interface B { readonly n: number; readonly more?: number }
interface Len { readonly length: number }

function lengths(...xs: readonly Len[]): number { return xs.length }
function two(a: number, b: number): number { return a - b }
export function listAtRecord(xs: ReadonlyMap<string, readonly number[]>): readonly (readonly [string, Len])[] { return [...xs] }
export function textAtRecord(s: string): number { return lengths(...s) }
export function setAtRecord(s: ReadonlySet<string>): readonly Len[] { return [...s] }
export function mapAtRecord(n: number): number { const m = new Map<string, Len>([["x", [n]], ["z", { length: 3 }]]); return m.size }
type Lens = { readonly [key: string]: Len }
export function recordInTuple(r: { readonly a: readonly number[] }): number { return new Map<string, Lens>([["x", r]]).size }
export function excessInMap(m: ReadonlyMap<string, A>): readonly (readonly [string, B])[] { return [...m] }
export function setOrNoneAtRecord(s: ReadonlySet<string> | undefined): readonly Len[] { return [...(s ?? [])] }
export function excessInMapOrNone(m: ReadonlyMap<string, A> | undefined): readonly (readonly [string, B])[] { return [...(m ?? [])] }
export function excessInListOrNone(m: readonly A[] | undefined): readonly B[] { return [...(m ?? [])] }
export function excessInList(m: readonly A[]): readonly B[] { return [...m] }
function given(...xs: readonly (readonly [string, B])[]): number { return xs.length }
export function excessInArgument(m: ReadonlyMap<string, A>): number { return given(...m) }
interface I { readonly n: number; inner?: () => number }
class C { readonly n: number = 1; inner(): number { return 1 } }
function instances(...xs: readonly (readonly [string, I])[]): number { return xs.length }
export function inheritedInArgument(m: ReadonlyMap<string, C>): number { return instances(...m) }
function sized(m: ReadonlyMap<string, Len>): number { return m.size }
// A map at a map: its values are judged, not its entries.
export function mapAtMap(m: ReadonlyMap<string, readonly number[]>): number { return sized(m) }
export function excessKey(n: number): string { const r: readonly A[] = [...[n].map((m) => ({ n: m, more: 1 }))]; return JSON.stringify(r) }
export function atTuple(n: number): number { const r: readonly [F, ...F[]] = [{ n, kids: [] }, ...[{ n, kids: [] }]]; return r.length }
export function noPlace(n: number): number { return [...[{ n, kids: [] }]].length }
export function tupleArgument(n: number): number { return two(...([n, 2] as const)) }
export function restOfTuple(t: readonly [string, string]): number { return lengths(...t) }
// A tuple is no list: the translator has no conversion. `[n, 2]` keeps its own type where it is no operand of a spread.
export function tupleOperand(t: readonly [number, number]): readonly number[] { return [...t] }
export function asConst(n: number): readonly number[] { return [n, 2] as const }
