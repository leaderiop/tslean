// T-P6-215: what is refused: `any` that no test of an `unknown` value explains, a type stated for an element that no test proved, and
// a use of the element that inspects nothing.

function show(v: unknown): string { return typeof v }

// Declared `any`.
export function anyValue(v: any): string { return Array.isArray(v) && v[0] === null ? "nil" : "no" }
export function anyList(xs: any[]): boolean { return xs[0] === null }
export function anyKept(xs: any[]): readonly string[] { return xs.filter((x) => x !== null).map((x) => show(x)) }
export function anyBound(xs: any[]): string { const x = xs[0]; return show(x) }
export function anyStated(v: unknown): string { if (!Array.isArray(v)) return ""; const x: any = v[0]; return show(x) }
export function anyLetStated(v: unknown): string { if (!Array.isArray(v)) return ""; let x: any = v[0]; x = 1; return show(x) }
export function anyOfElement(xs: readonly unknown[]): string { const x: any = xs[0]; return show(x) }
export function anyLetOfElement(xs: readonly unknown[]): string { let x: any = xs[0]; x = 1; return show(x) }

// `any[]` narrowed from a value that is no `unknown`, and lists whose elements are not the receiver's own.
export function ofEmptyType(x: {}): readonly string[] { return Array.isArray(x) ? x.map((y) => show(y)) : [] }
export function mapped(v: unknown): readonly unknown[] { return Array.isArray(v) ? v.map((x) => x) : [] }
export function sliced(v: unknown): number { return Array.isArray(v) ? v.slice(1).length : 0 }
function isAnything(n: number): n is any { return n > 0 }
export function keptNumbers(ns: readonly number[]): number { return ns.filter(isAnything).length }
export function slicedMapped(v: unknown): readonly string[] { return Array.isArray(v) ? v.slice(1).map((x) => show(x)) : [] }
export function keptNumbersMapped(ns: readonly number[]): readonly string[] { return ns.filter(isAnything).map((x) => show(x)) }

// A stated type: `any` is assignable to it, and nothing proved it.
export function statedString(v: unknown): string { if (!Array.isArray(v)) return ""; const x: string = v[0]; return x }
export function statedObject(v: unknown): string { if (!Array.isArray(v)) return ""; const x: object = v[0]; return show(x) }
export function statedLet(v: unknown): string { if (!Array.isArray(v)) return ""; let x: string = v[0]; return x }
export function statedList(v: unknown): number { if (!Array.isArray(v)) return 0; const x: string[] = v; return x.length }
export function statedPattern(v: unknown): string { if (!Array.isArray(v)) return ""; const [x]: string[] = v; return x ?? "" }
export function statedName(v: unknown): string { if (!Array.isArray(v)) return ""; const x = v[0]; const y: string = x; return y }

// A stated list of `unknown` values: no test proved the element a list.
type Items = readonly unknown[]
export function itemsWhole(v: unknown): string { if (!Array.isArray(v)) return ""; const x: unknown[] = v[0]; return show(x) }
export function itemsLength(v: unknown): number { if (!Array.isArray(v)) return 0; const x: unknown[] = v[0]; return x.length }
export function itemsMapped(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; const x: unknown[] = v[0]; return x.map((y) => show(y)) }
export function itemsLet(v: unknown): number { if (!Array.isArray(v)) return 0; let x: unknown[] = v[0]; return x.length }
export function itemsAlias(v: unknown): number { if (!Array.isArray(v)) return 0; const x: Items = v[0]; return x.length }
export function itemsName(v: unknown): number { if (!Array.isArray(v)) return 0; const x = v[0]; const y: unknown[] = x; return y.length }
export function itemsPattern(v: unknown): string { if (!Array.isArray(v)) return ""; const [y]: readonly unknown[] = v[0]; return show(y) }
export function itemsLoop(v: unknown): number { let n = 0; if (Array.isArray(v)) { for (const x of v) { const y: unknown[] = x; n += y.length } } return n }
export function itemsCallback(v: unknown): readonly number[] { return Array.isArray(v) ? v.map((x) => { const y: unknown[] = x; return y.length }) : [] }
export function itemsArm(v: unknown): number { if (!Array.isArray(v)) return 0; const x: unknown[] = v.length > 1 ? v[1] : v[0]; return x.length }
export function itemsAfterNil(v: unknown): number { if (!Array.isArray(v) || v[0] === null || v[0] === undefined) return 0; const x: unknown[] = v[0]; return x.length }
export function itemsOfInner(v: unknown): number { if (!Array.isArray(v) || !Array.isArray(v[0])) return 0; const x: unknown[] = v[0][0]; return x.length }
export function itemsOfKept(v: unknown): number { if (!Array.isArray(v)) return 0; const x: unknown[] = v.filter((y) => y !== null)[0]; return x.length }
export function itemsOfItems(v: unknown): number { if (!Array.isArray(v)) return 0; const x: unknown[][] = v; return x.length }

// A list of typed elements, a union of kinds, an operand, a store.
function isNums(v: unknown): v is number[] { return Array.isArray(v) }
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
export function typedElements(v: unknown): number { return Array.isArray(v) && isNums(v[0]) ? v[0].length : 0 }
export function typedName(xs: readonly unknown[]): number { if (!isNums(xs[0])) return 0; const x = xs[0]; return x.length }
export function union(v: unknown): string | number { return Array.isArray(v) && isKey(v[0]) ? v[0] : 0 }
export function unionLet(xs: readonly unknown[]): string { if (!isKey(xs[0])) return ""; let x = xs[0]; x = 1; return show(x) }
export function untested(v: unknown): string { return Array.isArray(v) ? show(v[0][0]) : "" }
export function concatenated(v: unknown): string { return Array.isArray(v) ? v[0] + "x" : "" }
export function keptByPredicate(v: unknown): readonly string[] { return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [] }

// A record type: the carrier is no value of it.
interface Named { readonly name: string }
export function record(v: unknown): Named { return Array.isArray(v) ? v[0] : { name: "" } }
