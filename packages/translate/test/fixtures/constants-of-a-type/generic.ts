// A generic over the literal: the record of an instance follows from the instance (T-P6-279).
type T<K extends string> = { readonly k: K; readonly n: number }
interface I<K extends string> { readonly k: K; readonly v: number }
type E = T<"a"> | T<"b">
const len = (s: string): number => s.length * 10 + (s === "a" ? 1 : 0)
const id = <K extends string>(x: T<K>): number => len(x.k) + x.n
const mk = <K extends string>(k: K, n: number): T<K> => ({ k, n })
const ik = <K extends string>(x: I<K>): string => x.k
const e = (x: E): number => (x.k === "a" ? x.n : -x.n)
export function g1(n: number): number { return id({ k: "a", n }) }
export function g2(n: number): number { const x: T<"a"> = { k: "a", n }; return id(x) }
export function g3(n: number): number { const x = mk("a", n); return len(x.k) + x.n }
export function g4(n: number): number { const x: I<"a"> = { k: "a", v: n }; return len(ik(x)) + len(x.k) }
export function g5(n: number): number { return e({ k: "b", n }) + e(mk("a", n)) }
export function g6(n: number): number { return id(mk("a", n)) + id(mk("bb", n)) + id({ k: String(n), n }) }
export function g7(n: number): number { const x: T<"a" | "b"> = { k: n > 1 ? "a" : "b", n }; return len(x.k) + id(x) }
// A test of the tag of a type argument that is one record: the answer is that of the record, true or false.
const isB = <X extends { readonly _tag: string }>(t: X): boolean => t._tag === "B"
export function g8(n: number): boolean { const a: { readonly _tag: "A"; readonly n: number } = { _tag: "A", n }; return isB(a) }
export function g9(n: number): boolean { const b: { readonly _tag: "B"; readonly n: number } = { _tag: "B", n }; return isB(b) }
