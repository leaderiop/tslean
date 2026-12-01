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

// 3. A named union whose tags differ only by case: both variants spell `ShA`.
export type Sh = { readonly kind: "a"; readonly v: number | null } | { readonly kind: "A"; readonly v: number | undefined }
export const shV = (s: Sh): number => (s.kind === "a" ? (s.v === null ? -1 : s.v) : s.v === undefined ? -2 : s.v)
export const shMake = (n: number): Sh => (n > 0 ? { kind: "a", v: n } : n < 0 ? { kind: "A", v: n } : { kind: "a", v: null })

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
