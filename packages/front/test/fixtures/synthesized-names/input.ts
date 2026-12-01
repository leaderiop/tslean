// T-P2-51: synthesized declaration names (`Enum` + members, `<alias>` + tag,
// `Record` + fields) are concatenations, so two different shapes, or a shape
// and a user declaration, can spell one name. Each pair below is such a
// collision; each function reads the member that the collision would lose.

// 1. Two aliases of different anonymous records with the same field name.
export type ᵤ0041 = { readonly p: number }
export type A = { readonly p: string }
export const p1 = (a: ᵤ0041): number => a.p
export const p2 = (a: A): string => a.p

// 2. A user interface named like the anonymous record of `{ q }`.
export interface RecordQ { readonly r: string }
export type Q = { readonly q: number }
export const r1 = (s: RecordQ): string => s.r
export const q1 = (s: Q): number => s.q

// 3. A named union whose tags differ only by case: both variants spell `ShB`.
export type Sh = { readonly kind: "b"; readonly v: number | null } | { readonly kind: "B"; readonly v: number | undefined }
export const shV = (s: Sh): number => (s.kind === "b" ? (s.v === null ? -1 : s.v) : s.v === undefined ? -2 : s.v)
export const shMake = (n: number): Sh => {
  if (n > 0) return { kind: "b", v: n }
  if (n < 0) return { kind: "B", v: n }
  return { kind: "b", v: null }
}

// 4. Concatenation: `"a" | "bC"` and `"aB" | "c"` both spell `EnumABC`.
export type E1 = "a" | "bC"
export type E2 = "aB" | "c"
export const e1 = (e: E1): string => e
export const e2 = (e: E2): string => e
export const e1Is = (e: E1): boolean => e === "bC"
export const e2Is = (e: E2): boolean => e === "aB"

// 5. Lone surrogates: `"B" | "\uD800" | "\uDC00"` and `"B" | "𐀀"` both spell `EnumB𐀀`.
export type L1 = "B" | "\uD800" | "\uDC00"
export type L2 = "B" | "\u{10000}"
export const l1Len = (e: L1): number => e.length
export const l2Len = (e: L2): number => e.length

// 6. `{ p: number | null }` and `{ p: number | undefined }`: one field name, two field types.
export type N1 = { readonly p: number | null }
export type N2 = { readonly p: number | undefined }
export const n1 = (x: N1): number => x.p ?? -1
export const n2 = (x: N2): number => x.p ?? -2

// 7. A user interface named like a synthesized enum.
export interface EnumXY { readonly w: number }
export type XY = "x" | "y"
export const xyW = (s: EnumXY): number => s.w
export const xy = (e: XY): string => e

// 8. A user interface named like a named union's variant record.
export type Tg = { readonly kind: "m"; readonly m: number } | { readonly kind: "o"; readonly o: string }
export interface TgM { readonly z: boolean }
export const tg = (t: Tg): number => (t.kind === "m" ? t.m : t.o.length)
export const tgZ = (t: TgM): boolean => t.z

// 9. Two named unions whose variant records spell one name: `U` + `AB` and `UA` + `B`.
export type U = { readonly kind: "aB"; readonly x: number } | { readonly kind: "c"; readonly y: number }
export type UA = { readonly kind: "b"; readonly s: string } | { readonly kind: "d"; readonly t: string }
export const u = (v: U): number => (v.kind === "aB" ? v.x : v.y)
export const ua = (v: UA): string => (v.kind === "b" ? v.s : v.t)

// 10. As 9, but the second union is met while the first one's members map (a field of its later variant).
export type V = { readonly kind: "aB"; readonly z: number } | { readonly kind: "c"; readonly inner: VA }
export type VA = { readonly kind: "b"; readonly s: string; readonly k: number } | { readonly kind: "d"; readonly e: string }
export const va = (w: VA): string => (w.kind === "b" ? `${w.s}${w.k}` : w.e)
export const v = (w: V): string => (w.kind === "aB" ? `${w.z}` : va(w.inner))

// 11. A named union's variant record spells a user ALIAS of a union, declared after it: `Wv` + `C` and `type WvC`.
export type Wv = { readonly kind: "c"; readonly n: number } | { readonly kind: "d"; readonly m: number }
export type WvC = { readonly kind: "x"; readonly a: number } | { readonly kind: "y"; readonly b: number }
export const wv = (w: Wv): number => (w.kind === "c" ? w.n : w.m)
export const wvc = (w: WvC): number => (w.kind === "x" ? w.a : w.b)

// 12. A user string enum named like the synthesized enum of the same member NAMES, but other values.
export enum EnumRS { r = "s", s = "r" }
export const rs = (e: "r" | "s"): string => e
export const rsEnum = (e: EnumRS): string => e

// 13. An enum mapped while a named union is in flight spells that union's reserved variant name: `Enum` + `PQ`.
export type Enum = { readonly kind: "pQ"; readonly a: number } | { readonly kind: "z"; readonly e: "p" | "q" }
export const en = (x: Enum): string => (x.kind === "pQ" ? `${x.a}` : x.e)

// Rows: each takes a number, builds the colliding shapes and reads them back (compared with Node in real Lean).
export const p1Row = (n: number): number => p1({ p: n })
export const p2Row = (n: number): string => p2({ p: `s${n}` })
export const rqRow = (n: number): string => `${r1({ r: `r${n}` })}${q1({ q: n })}`
export const shRow = (n: number): number => shV(shMake(n))
export const e1Of = (n: number): E1 => (n > 0 ? "a" : "bC")
export const e2Of = (n: number): E2 => (n > 0 ? "aB" : "c")
export const eRow = (n: number): string => `${e1(e1Of(n))}|${e2(e2Of(n))}|${e1Is(e1Of(n))}|${e2Is(e2Of(n))}`
export const l1Of = (n: number): L1 => (n > 0 ? "\uD800" : n < 0 ? "\uDC00" : "B")
export const l2Of = (n: number): L2 => (n > 0 ? "\u{10000}" : "B")
export const lRow = (n: number): number => l1Len(l1Of(n)) * 10 + l2Len(l2Of(n))
export const nRow = (n: number): number => n1({ p: n > 0 ? n : null }) + n2({ p: n < 0 ? n : undefined })
export const xyRow = (n: number): string => `${xyW({ w: n })}${xy(n > 0 ? "x" : "y")}`
export const tgRow = (n: number): number => tg(n > 0 ? { kind: "m", m: n } : { kind: "o", o: `o${n}` }) + (tgZ({ z: n > 1 }) ? n : -n)
export const uOf = (n: number): U => (n > 0 ? { kind: "aB", x: n } : { kind: "c", y: -n })
export const uaOf = (n: number): UA => {
  if (n > 0) return { kind: "b", s: "s" }
  return { kind: "d", t: "t" }
}
export const uRow = (n: number): string => `${u(uOf(n))}${ua(uaOf(n))}`
export const vaOf = (n: number): VA => {
  if (n < 0) return { kind: "b", s: "bs", k: n }
  return { kind: "d", e: "de" }
}
export const vOf = (n: number): V => {
  if (n > 0) return { kind: "aB", z: n }
  return { kind: "c", inner: vaOf(n) }
}
export const vRow = (n: number): string => `${v(vOf(n))}${va({ kind: "d", e: "x" })}`
export const wvRow = (n: number): number => wv(n > 0 ? { kind: "c", n } : { kind: "d", m: -n }) * 10 + wvc(n > 1 ? { kind: "x", a: n } : { kind: "y", b: 1 })
export const rsRow = (n: number): string => rs(n > 0 ? "r" : "s")
export const enRow = (n: number): string => en(n > 0 ? { kind: "pQ", a: n } : { kind: "z", e: n < 0 ? "p" : "q" })

// A named union refused (WeakMap field) after its first variant reserved `Rf2P`: the rollback of the refused union releases
// the reservation, so the later union `Rf`, whose variant `2P` spells `Rf2P` too, keeps the readable name.
export type Rf2 = { readonly kind: "p"; readonly a: number } | { readonly kind: "q"; readonly f: WeakMap<object, number> }
export const rf2 = (b: Rf2): number => (b.kind === "p" ? b.a : 0)
export type Rf = { readonly kind: "2P"; readonly z: number } | { readonly kind: "y"; readonly w: number }
export const rf = (b: Rf): number => (b.kind === "2P" ? b.z : b.w)
