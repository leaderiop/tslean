// T-P6-214: a field declared `unknown` read by a literal key, `e["v"]` and `e?.["v"]`, holds the value `e.v` holds wherever a
// test narrowed it: after `!== undefined`, `!== null`, `typeof` and `Array.isArray`, with no nil and with each.

export type N<T> = T | null | undefined
export interface R { readonly v: unknown; readonly n: number }
export interface Outer { readonly inner: R; readonly maybe?: R }
export type Style = { readonly date: string } | { readonly time: string }
export interface Styled { readonly style: Style; readonly pair: readonly [Style, number] }
const K = "v"

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }

// No nil: tested by the key, read by the key.
export function notUndefined(e: R): string { return e["v"] !== undefined ? show(e["v"]) : "absent" }
export function notNull(e: R): string { return e["v"] !== null ? show(e["v"]) : "is null" }
export function neither(e: R): string { return e["v"] !== null && e["v"] !== undefined ? show(e["v"]) : "nil" }
export function present(e: R): unknown { return e["v"] !== undefined ? e["v"] : "absent" }
export function size(e: R): number { return Array.isArray(e["v"]) ? e["v"].length : -1 }
export function mapped(e: R): string[] { return Array.isArray(e["v"]) ? e["v"].map((x) => show(x)) : [] }
export function each(e: R): string { let out = ""; if (Array.isArray(e["v"])) { for (const x of e["v"]) out = out + show(x) } return out }
export function text(e: R): string { return typeof e["v"] === "string" ? e["v"] : "no" }
export function double(e: R): number { return typeof e["v"] === "number" ? e["v"] * 2 : 0 }
export function isUndefined(e: R): undefined { return e["v"] === undefined ? e["v"] : undefined }
export function isNull(e: R): unknown { return e["v"] === null ? e["v"] : "other" }
export function values(e: R): string[] { return typeof e["v"] === "object" && e["v"] !== null ? Object.values(e["v"]).map((x) => show(x)) : [] }
export function wrapped(e: R): string { return (e["v"]) !== undefined ? show((e["v"])) : "absent" }

// The key spelled otherwise, and the two spellings mixed: the checker narrows one place.
export function byTemplate(e: R): string { return e[`v`] !== undefined ? show(e[`v`]) : "absent" }
export function byConstant(e: R): number { return Array.isArray(e[K]) ? e[K].length : -1 }
export function mappedByConstant(e: R): string[] { return Array.isArray(e[K]) ? e[K].map((x) => show(x)) : [] }
export function testedByName(e: R): string { return e.v !== undefined ? show(e["v"]) : "absent" }
export function readByName(e: R): string { return e["v"] !== undefined ? show(e.v) : "absent" }

// Under `?.`, at each nil.
export function chainUndefined(e: R | undefined): string { return e?.["v"] !== undefined ? show(e?.["v"]) : "absent" }
export function chainNull(e: R | null): string { return e?.["v"] !== undefined ? show(e?.["v"]) : "absent" }
export function chainNotUndefined(e: N<R>): string { return e?.["v"] !== undefined ? show(e?.["v"]) : "absent" }
export function chainNotNull(e: N<R>): string { return e?.["v"] !== null ? show(e?.["v"]) : "is null" }
export function chainPresent(e: N<R>): string { return e?.["v"] !== undefined ? show(e["v"]) : "absent" }
export function chainSize(e: N<R>): number { return Array.isArray(e?.["v"]) ? e?.["v"].length : -1 }
export function chainMapped(e: N<R>): string[] { return Array.isArray(e?.["v"]) ? e?.["v"].map((x) => show(x)) : [] }
export function chainText(e: N<R>): string { return typeof e?.["v"] === "string" ? e?.["v"] : "no" }
export function chainAbsent(e: N<R>): undefined { return e?.["v"] === undefined ? e?.["v"] : undefined }

// Inside another receiver.
export function nested(o: Outer): string { return o["inner"]["v"] !== undefined ? show(o["inner"]["v"]) : "absent" }
export function nestedChain(o: N<Outer>): number { return Array.isArray(o?.["maybe"]?.["v"]) ? o?.["maybe"]?.["v"].length : -1 }
export function ofElement(es: readonly R[]): string { return es[0]?.["v"] !== undefined ? show(es[0]?.["v"]) : "absent" }

// The other type a declared field carries: records with no tag, narrowed by `in` and read through either spelling.
export function styled(s: Styled): string { return "date" in s["style"] ? s["style"].date : s["style"].time }
export function styledByKeys(s: Styled): string { return "date" in s["style"] ? s["style"]["date"] : s["style"]["time"] }
export function pairStyled(s: Styled): string { return "date" in s["pair"][0] ? s["pair"][0].date : s["pair"][0]["time"] }
export function styledWhole(s: Styled): string { return "date" in s["style"] ? styled({ style: s["style"], pair: s.pair }) : "time" }

// Computed by a constant.
export const OF_LIST = size({ v: [1, 2], n: 0 })
export const OF_TEXT = notUndefined({ v: "a", n: 0 })
export const OF_NONE = chainNotUndefined(null)
