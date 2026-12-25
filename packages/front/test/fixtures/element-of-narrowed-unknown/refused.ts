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

// A stated type: `any` is assignable to it, and nothing proved it.
export function statedString(v: unknown): string { if (!Array.isArray(v)) return ""; const x: string = v[0]; return x }
export function statedObject(v: unknown): string { if (!Array.isArray(v)) return ""; const x: object = v[0]; return show(x) }
export function statedLet(v: unknown): string { if (!Array.isArray(v)) return ""; let x: string = v[0]; return x }
export function statedList(v: unknown): number { if (!Array.isArray(v)) return 0; const x: string[] = v; return x.length }
export function statedPattern(v: unknown): string { if (!Array.isArray(v)) return ""; const [x]: string[] = v; return x ?? "" }
export function statedName(v: unknown): string { if (!Array.isArray(v)) return ""; const x = v[0]; const y: string = x; return y }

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
