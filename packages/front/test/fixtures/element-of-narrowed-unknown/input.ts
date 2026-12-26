// T-P6-215: an element of an `unknown` value that `Array.isArray` narrowed is an `unknown` value. The function `f` + place reads the
// element of that place in each form: a parameter, a field by its name and by a key, an element, a member of a tuple, a callback's
// parameter, the binding of a `for…of`, a name.

interface Box { readonly v: unknown }
function show(v: unknown): string { return typeof v }

export function ofParameter(v: unknown): boolean { return Array.isArray(v) && v[0] === null }
export function ofField(b: Box): boolean { return Array.isArray(b.v) && b.v[0] === null }
export function ofKey(b: Box): boolean { return Array.isArray(b["v"]) && b["v"][0] === null }
export function ofElement(xs: readonly unknown[]): boolean { return Array.isArray(xs[0]) && xs[0][0] === null }
export function ofMember(t: readonly [string, unknown]): boolean { return Array.isArray(t[1]) && t[1][0] === null }
export function ofChain(xs: readonly unknown[] | undefined): boolean { return Array.isArray(xs?.[0]) && xs[0][0] === null }
export function ofCallback(v: unknown): boolean { return Array.isArray(v) && v.some((x) => Array.isArray(x) && x[0] === null) }
export function ofLoop(v: unknown): number { let n = 0; if (Array.isArray(v)) { for (const x of v) { if (Array.isArray(x) && x[0] === null) n += 1 } } return n }
export function ofName(v: unknown): boolean { if (!Array.isArray(v)) return false; const x = v[1]; return Array.isArray(x) && x[0] === null }
export function ofListName(v: unknown): boolean { if (!Array.isArray(v)) return false; const ys = v; return ys[0] === null }
export function ofKept(v: unknown): boolean { return Array.isArray(v) && v.filter((x) => x !== undefined)[0] === null }

// The parameter of a callback over each list.
export function overElement(xs: readonly unknown[]): readonly string[] { return Array.isArray(xs[0]) ? xs[0].map((x) => show(x)) : [] }
export function overInner(v: unknown): readonly string[] { return Array.isArray(v) && Array.isArray(v[0]) ? v[0].map((x) => show(x)) : [] }
export function overListName(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; const ys = v; return ys.map((x) => show(x)) }
export function overKept(v: unknown): readonly string[] { return Array.isArray(v) ? v.filter((x) => x !== null).map((x) => show(x)) : [] }
export function overKeptTwice(b: Box): readonly string[] { return Array.isArray(b.v) ? b.v.filter((x) => x !== null).filter((x) => x !== undefined).map((x) => show(x)) : [] }
export function overChain(xs: readonly unknown[] | undefined): readonly string[] { return Array.isArray(xs?.[0]) ? xs[0].map((x) => show(x)) : [] }
export function overValues(xs: readonly unknown[]): readonly string[] { return typeof xs[0] === "object" && xs[0] !== null ? Object.values(xs[0]).map((x) => show(x)) : [] }
export function overValuesOfInner(v: unknown): readonly string[] { return Array.isArray(v) ? Object.values(v[0]).map((x) => show(x)) : [] }

// The type a name is bound at.
export function bound(v: unknown): string { if (!Array.isArray(v)) return ""; const x = v[0]; return show(x) }
export function boundLet(v: unknown): string { if (!Array.isArray(v)) return ""; let x = v[0]; x = 1; return show(x) }
export function boundPattern(v: unknown): string { if (!Array.isArray(v)) return ""; const [x] = v; return show(x) }
export function boundAfterNil(xs: readonly unknown[]): string { if (xs[0] === null || xs[0] === undefined) return ""; const x = xs[0]; return show(x) }
export function boundUnion(xs: readonly unknown[]): string { if (typeof xs[0] !== "string" && typeof xs[0] !== "number") return ""; const x = xs[0]; return typeof x }
export function boundStated(xs: readonly unknown[]): string { if (xs[0] === null || xs[0] === undefined) return ""; const x: {} = xs[0]; return show(x) }
// A type the test proved and the model does not have (`symbol`): the wider type stated is proven too, and the name holds the carrier.
function isSymbol(v: unknown): v is symbol { return typeof v === "symbol" }
export function boundNoType(xs: readonly unknown[]): string { if (!isSymbol(xs[0])) return ""; const x: {} = xs[0]; return show(x) }
export function boundKind(xs: readonly unknown[]): string { if (typeof xs[0] !== "string") return ""; const x = xs[0]; return x }
export function boundItems(v: unknown): number { if (!Array.isArray(v)) return 0; const x = v; return x.length }
