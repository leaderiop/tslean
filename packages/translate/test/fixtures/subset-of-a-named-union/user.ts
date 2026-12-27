import { area, holder, none, ofSome, shape, some, somes } from "./shared.ts"

export function result(n: number): number { return area(some(n)) }
export function parameter(n: number): number { return ofSome(some(n)) + ofSome({ k: "leaf", n }) }
export function field(n: number): number { return area(holder(n).one) + ofSome(holder(n).one) }
export function constant(n: number): number { return area(none) + n }
export function list(n: number): number { return somes(n).map((s) => area(s)).reduce((a, b) => a + b, 0) }
export function tested(n: number): number { const s = shape(n); if (s.k === "more") return s.s.length; const t = s; return area(t) + ofSome(t) }
export function rest(n: number): number { const s = shape(n); switch (s.k) { case "more": return 0; case "leaf": case "none": return area(s) + ofSome(s) } }
