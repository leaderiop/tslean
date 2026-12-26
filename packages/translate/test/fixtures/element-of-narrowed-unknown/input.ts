// T-P6-215: an element of an `unknown` value that `Array.isArray` narrowed is an `unknown` value wherever it is read. Each
// function is run in Node and in Lean on lists of every kind, holes and nils included.

interface Box { readonly v: unknown; readonly n: number }
function show(v: unknown): string { return typeof v === "string" ? v : v === null ? "null" : typeof v }

// The narrowed place: a parameter, a local, a field (by its name and by a key), an element, a member of a tuple.
export function ofParameter(v: unknown): string { return Array.isArray(v) ? show(v[0]) : "no" }
export function ofEarlyReturn(v: unknown): string { if (!Array.isArray(v)) return "no"; return show(v[1]) }
export function ofLocal(xs: readonly unknown[]): string { const v = xs[0]; return Array.isArray(v) ? show(v[0]) : "no" }
export function ofField(b: Box): string { return Array.isArray(b.v) ? show(b.v[0]) : "no" }
export function ofKey(b: Box): string { return Array.isArray(b["v"]) ? show(b["v"][0]) : "no" }
export function ofElement(xs: readonly unknown[]): string { return Array.isArray(xs[0]) ? show(xs[0][0]) : "no" }
export function ofMember(t: readonly [unknown, number]): string { return Array.isArray(t[0]) ? show(t[0][0]) : "no" }
export function ofChain(b: Box | null): string { return Array.isArray(b?.v) ? show(b.v[0]) : "no" }

// Tested where it is read.
export function isNull(v: unknown): boolean { return Array.isArray(v) && v[0] === null }
export function isUndefined(v: unknown): boolean { return Array.isArray(v) && undefined === v[0] }
export function kind(b: Box): string { return Array.isArray(b.v) ? typeof b.v[0] : "no" }
export function text(v: unknown): string { return Array.isArray(v) && typeof v[0] === "string" ? v[0] : "no" }
export function double(xs: readonly unknown[]): number { return Array.isArray(xs[0]) && typeof xs[0][0] === "number" ? xs[0][0] * 2 : -1 }
export function presentOnly(v: unknown): string { return Array.isArray(v) && v[0] !== null && v[0] !== undefined ? show(v[0]) : "no" }
export function switched(v: unknown): string { if (!Array.isArray(v)) return "no"; switch (typeof v[0]) { case "string": return v[0]; default: return "other" } }
export function included(v: unknown): boolean { return Array.isArray(v) && v.includes(v[1]) }
export function own(v: unknown): string { return Array.isArray(v) && v[0] !== null && v[0] !== undefined && Object.hasOwn(v[0], "k") ? "own" : "no" }

// A list in the list.
export function inner(v: unknown): number { return Array.isArray(v) && Array.isArray(v[0]) ? v[0].length : -1 }
export function innerOfField(b: Box): string { return Array.isArray(b.v) && Array.isArray(b.v[0]) ? show(b.v[0][0]) : "no" }
export function innerOfElement(xs: readonly unknown[]): number { return Array.isArray(xs[0]) && Array.isArray(xs[0][0]) ? xs[0][0].length : -1 }
export function innerMapped(v: unknown): readonly string[] { return Array.isArray(v) && Array.isArray(v[0]) ? v[0].map((x) => show(x)) : [] }
export function innerEach(v: unknown): string { let s = ""; if (Array.isArray(v) && Array.isArray(v[0])) { for (const x of v[0]) s += show(x) } return s }
export function innerSome(v: unknown): boolean { return Array.isArray(v) && v.some((x) => Array.isArray(x) && x.some((y) => y === null)) }
export function innerCounts(v: unknown): readonly number[] { return Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x.filter((y) => y !== null).length : -1)) : [] }

// Returned, kept in a literal, in an arm.
export function returned(v: unknown): unknown { return Array.isArray(v) ? v[0] : "no" }
export function held(v: unknown): Box { return Array.isArray(v) ? { v: v[0], n: 1 } : { v: "no", n: 0 } }
export function arm(v: unknown): unknown { return Array.isArray(v) ? (v.length > 1 ? v[1] : v[0]) : "no" }

// Bound to a name.
export function bound(v: unknown): string { if (!Array.isArray(v)) return "no"; const x = v[0]; return show(x) }
export function boundAtUnknown(b: Box): string { if (!Array.isArray(b.v)) return "no"; const x: unknown = b.v[0]; return show(x) }
export function boundOfElement(xs: readonly unknown[]): string { if (!Array.isArray(xs[0])) return "no"; const x = xs[0][0]; return typeof x === "string" ? x : x === null ? "nil" : "other" }
export function boundList(v: unknown): string { if (!Array.isArray(v)) return "no"; const x = v[0]; return Array.isArray(x) ? show(x[0]) : "other" }
export function boundTwice(v: unknown): string { if (!Array.isArray(v)) return "no"; const x = v[0]; const y = x; return y === undefined ? "absent" : show(y) }
export function boundShorthand(v: unknown): Box { if (!Array.isArray(v)) return { v: "no", n: 0 }; const n = 2; const v0 = v[0]; return { v: v0, n } }
export function boundArm(v: unknown): string { if (!Array.isArray(v)) return "no"; const x = v.length > 1 ? v[1] : v[0]; return show(x) }
export function assigned(v: unknown): string { if (!Array.isArray(v)) return "no"; let x = v[0]; if (x === null) x = "was null"; return show(x) }
export function pattern(v: unknown): string { if (!Array.isArray(v)) return "no"; const [x, , y] = v; return show(x) + show(y) }
export function patternOfElement(xs: readonly unknown[]): string { if (!Array.isArray(xs[0])) return "no"; const [x] = xs[0]; return x === null ? "nil" : show(x) }
export function listName(v: unknown): string { if (!Array.isArray(v)) return "no"; const ys = v; return show(ys[0]) }
export function listNameMapped(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; const ys = v; return ys.map((x) => show(x)) }
export function listAssigned(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; let ys = v; if (ys.length > 1) ys = [1]; return ys.map((x) => show(x)) }
export function listAtUnknown(v: unknown): string { if (!Array.isArray(v)) return "no"; const ys: unknown = v; return Array.isArray(ys) ? show(ys[0]) : show(ys) }
export function listAtUnknownLet(v: unknown): string { if (!Array.isArray(v)) return "no"; let ys: unknown = v; if (v.length > 1) ys = "long"; return show(ys) }
export function listStated(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; const y: unknown[] = v; return y.map((x) => show(x)) }
export function listStatedLet(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; let y: unknown[] = v; if (y.length > 1) y = [1]; return y.map((x) => show(x)) }
export function listStatedPattern(v: unknown): string { if (!Array.isArray(v)) return "no"; const [y]: readonly unknown[] = v; return show(y) }
export function innerStated(v: unknown): readonly string[] { if (!Array.isArray(v) || !Array.isArray(v[0])) return ["no"]; const y: unknown[] = v[0]; return y.map((x) => show(x)) }
export function innerStatedPattern(v: unknown): string { if (!Array.isArray(v) || !Array.isArray(v[0])) return "no"; const [y]: readonly unknown[] = v[0]; return show(y) }
export function innerStatedOfName(v: unknown): number { if (!Array.isArray(v)) return -1; const x = v[0]; if (!Array.isArray(x)) return -2; const y: unknown[] = x; return y.length }
export function literalAtUnknown(n: number): string { const v: unknown = n > 0 ? [undefined, null] : [null, undefined]; return Array.isArray(v) ? show(v[0]) : "no" }
export function inCallback(v: unknown): readonly boolean[] { return Array.isArray(v) ? v.map((x) => { const y = x; return y === null }) : [] }

// A name of a tested value, at every type a test leaves.
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
export function rebound(xs: readonly unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; const y = x; return show(y) }
export function reboundParameter(x: unknown): string { if (x === null || x === undefined) return "nil"; const y = x; return Array.isArray(y) ? show(y[0]) : show(y) }
export function reboundField(b: Box): string { if (b.v === null || b.v === undefined) return "nil"; const y = b.v; return show(y) }
export function reboundKey(x: unknown): string { if (!isKey(x)) return "no"; const y = x; return typeof y === "string" ? y : "num" }
export function reboundObject(x: unknown): number { if (typeof x !== "object" || x === null) return -1; const y: object = x; return Object.keys(y).length }
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
export function reboundRecord(xs: readonly unknown[]): Record<string, unknown> { if (!isRecord(xs[0])) return {}; const r = xs[0]; return r }
export function reboundRecordKey(xs: readonly unknown[], k: string): string { if (!isRecord(xs[0])) return "no"; const r = xs[0]; return show(r[k]) }

// The elements a call keeps of the list.
export function kept(v: unknown): readonly string[] { return Array.isArray(v) ? v.filter((x) => x !== null).map((x) => show(x)) : [] }
export function keptOfField(b: Box): readonly string[] { return Array.isArray(b.v) ? b.v.filter((x) => x !== null).map((x) => show(x)) : [] }
export function keptOfElement(xs: readonly unknown[]): readonly string[] { return Array.isArray(xs[0]) ? xs[0].filter((x) => x !== undefined).map((x) => show(x)) : [] }
export function keptOfValues(b: Box): readonly string[] { return typeof b.v === "object" && b.v !== null ? Object.values(b.v).filter((x) => x !== null).map((x) => show(x)) : [] }
export function keptTwice(v: unknown): readonly string[] { return Array.isArray(v) ? v.filter((x) => x !== null).filter((x) => x !== undefined).map((x) => show(x)) : [] }
export function keptFirst(v: unknown): string { return Array.isArray(v) ? show(v.filter((x) => x !== null)[0]) : "no" }
export function keptReturned(v: unknown): readonly unknown[] { return Array.isArray(v) ? v.filter((x) => x !== null) : [] }
export function keptName(v: unknown): readonly string[] { if (!Array.isArray(v)) return []; const ys = v.filter((x) => x !== null); return ys.map((x) => show(x)) }
export function keptEach(v: unknown): string { let s = ""; if (Array.isArray(v)) { for (const x of v.filter((y) => y !== null)) s += show(x) } return s }

// The values of an object read in place.
export function valuesOfElement(xs: readonly unknown[]): readonly string[] { return typeof xs[0] === "object" && xs[0] !== null ? Object.values(xs[0]).map((x) => show(x)) : [] }
export function valuesOfMember(t: readonly [unknown, number]): readonly string[] { return typeof t[0] === "object" && t[0] !== null ? Object.values(t[0]).map((x) => show(x)) : [] }
export function valuesOfInner(v: unknown): readonly string[] { return Array.isArray(v) && typeof v[0] === "object" && v[0] !== null ? Object.values(v[0]).map((x) => show(x)) : [] }
export function keysOfElement(xs: readonly unknown[]): number { return typeof xs[0] === "object" && xs[0] !== null ? Object.keys(xs[0]).length : -1 }

// A use of the element that the checker, which types it `any`, does not ask to test.
export function keysUntested(v: unknown): number { return Array.isArray(v) ? Object.keys(v[0]).length : -1 }
export function valuesUntested(v: unknown): readonly string[] { return Array.isArray(v) ? Object.values(v[0]).map((x) => show(x)) : [] }
export function ownUntested(v: unknown): boolean { return Array.isArray(v) && Object.hasOwn(v[0], "k") }
export function readUntested(v: unknown, k: string): string { return Array.isArray(v) ? show(v[0][k]) : "no" }

export const OF_LIST = ofParameter(["a", "b"])
export const BOUND = bound([null])
export const KEPT = kept(["a", "b"])
export const INNER = innerOfElement([[["a", "b"]]])
