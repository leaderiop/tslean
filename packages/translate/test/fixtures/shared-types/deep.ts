/** T-P6-382: types of 30 levels that mention the next one twice. Written out, each has 2^31 nodes, and a pass that walks one once for each
 * path does not end. Lean is not asked about these: its compiler reads a type as a tree. */

export interface Point { readonly x: number; readonly y: number }
type T0 = readonly [T1, T1]
type T1 = readonly [T2, T2]
type T2 = readonly [T3, T3]
type T3 = readonly [T4, T4]
export type T4 = readonly [T5, T5]
type T5 = readonly [T6, T6]
type T6 = readonly [T7, T7]
type T7 = readonly [T8, T8]
type T8 = readonly [T9, T9]
type T9 = readonly [T10, T10]
type T10 = readonly [T11, T11]
type T11 = readonly [T12, T12]
type T12 = readonly [T13, T13]
type T13 = readonly [T14, T14]
type T14 = readonly [T15, T15]
type T15 = readonly [T16, T16]
type T16 = readonly [T17, T17]
type T17 = readonly [T18, T18]
type T18 = readonly [T19, T19]
type T19 = readonly [T20, T20]
type T20 = readonly [T21, T21]
type T21 = readonly [T22, T22]
type T22 = readonly [T23, T23]
type T23 = readonly [T24, T24]
type T24 = readonly [T25, T25]
type T25 = readonly [T26, T26]
type T26 = readonly [T27, T27]
type T27 = readonly [T28, T28]
type T28 = readonly [T29, T29]
type T29 = readonly [T30, T30]
type T30 = Point
type F0 = (f: F1) => F1
type F1 = (f: F2) => F2
type F2 = (f: F3) => F3
type F3 = (f: F4) => F4
type F4 = (f: F5) => F5
type F5 = (f: F6) => F6
type F6 = (f: F7) => F7
type F7 = (f: F8) => F8
type F8 = (f: F9) => F9
type F9 = (f: F10) => F10
type F10 = (f: F11) => F11
type F11 = (f: F12) => F12
type F12 = (f: F13) => F13
type F13 = (f: F14) => F14
type F14 = (f: F15) => F15
type F15 = (f: F16) => F16
type F16 = (f: F17) => F17
type F17 = (f: F18) => F18
type F18 = (f: F19) => F19
type F19 = (f: F20) => F20
type F20 = (f: F21) => F21
type F21 = (f: F22) => F22
type F22 = (f: F23) => F23
type F23 = (f: F24) => F24
type F24 = (f: F25) => F25
type F25 = (f: F26) => F26
type F26 = (f: F27) => F27
type F27 = (f: F28) => F28
type F28 = (f: F29) => F29
type F29 = (f: F30) => F30
type F30 = number
type U0 = readonly [U1, U1]
type U1 = readonly [U2, U2]
type U2 = readonly [U3, U3]
type U3 = readonly [U4, U4]
type U4 = readonly [U5, U5]
type U5 = readonly [U6, U6]
type U6 = readonly [U7, U7]
type U7 = readonly [U8, U8]
type U8 = readonly [U9, U9]
type U9 = readonly [U10, U10]
type U10 = readonly [U11, U11]
type U11 = readonly [U12, U12]
type U12 = readonly [U13, U13]
type U13 = readonly [U14, U14]
type U14 = readonly [U15, U15]
type U15 = readonly [U16, U16]
type U16 = readonly [U17, U17]
type U17 = readonly [U18, U18]
type U18 = readonly [U19, U19]
type U19 = readonly [U20, U20]
type U20 = readonly [U21, U21]
type U21 = readonly [U22, U22]
type U22 = readonly [U23, U23]
type U23 = readonly [U24, U24]
type U24 = readonly [U25, U25]
type U25 = readonly [U26, U26]
type U26 = readonly [U27, U27]
type U27 = readonly [U28, U28]
type U28 = readonly [U29, U29]
type U29 = readonly [U30, U30]
type U30 = string | number
type N0 = readonly [N1, N1]
type N1 = readonly [N2, N2]
type N2 = readonly [N3, N3]
type N3 = readonly [N4, N4]
type N4 = readonly [N5, N5]
type N5 = readonly [N6, N6]
type N6 = readonly [N7, N7]
type N7 = readonly [N8, N8]
type N8 = readonly [N9, N9]
type N9 = readonly [N10, N10]
type N10 = readonly [N11, N11]
type N11 = readonly [N12, N12]
type N12 = readonly [N13, N13]
type N13 = readonly [N14, N14]
type N14 = readonly [N15, N15]
type N15 = readonly [N16, N16]
type N16 = readonly [N17, N17]
type N17 = readonly [N18, N18]
type N18 = readonly [N19, N19]
type N19 = readonly [N20, N20]
type N20 = readonly [N21, N21]
type N21 = readonly [N22, N22]
type N22 = readonly [N23, N23]
type N23 = readonly [N24, N24]
type N24 = readonly [N25, N25]
type N25 = readonly [N26, N26]
type N26 = readonly [N27, N27]
type N27 = readonly [N28, N28]
type N28 = readonly [N29, N29]
type N29 = readonly [N30, N30]
type N30 = number
type M0 = readonly [readonly M1[], M1 | undefined]
type M1 = readonly [readonly M2[], M2 | undefined]
type M2 = readonly [readonly M3[], M3 | undefined]
type M3 = readonly [readonly M4[], M4 | undefined]
type M4 = readonly [readonly M5[], M5 | undefined]
type M5 = readonly [readonly M6[], M6 | undefined]
type M6 = readonly [readonly M7[], M7 | undefined]
type M7 = readonly [readonly M8[], M8 | undefined]
type M8 = readonly [readonly M9[], M9 | undefined]
type M9 = readonly [readonly M10[], M10 | undefined]
type M10 = readonly [readonly M11[], M11 | undefined]
type M11 = readonly [readonly M12[], M12 | undefined]
type M12 = boolean
type H0 = readonly [H1, H1]
type H1 = readonly [H2, H2]
type H2 = readonly [H3, H3]
type H3 = readonly [H4, H4]
type H4 = readonly [H5, H5]
type H5 = readonly [H6, H6]
type H6 = readonly [H7, H7]
type H7 = readonly [H8, H8]
type H8 = readonly [H9, H9]
type H9 = readonly [H10, H10]
type H10 = readonly [H11, H11]
type H11 = readonly [H12, H12]
type H12 = readonly [H13, H13]
type H13 = readonly [H14, H14]
type H14 = readonly [H15, H15]
type H15 = readonly [H16, H16]
type H16 = readonly [H17, H17]
type H17 = readonly [H18, H18]
type H18 = readonly [H19, H19]
type H19 = readonly [H20, H20]
type H20 = readonly [H21, H21]
type H21 = readonly [H22, H22]
type H22 = readonly [H23, H23]
type H23 = readonly [H24, H24]
type H24 = readonly [H25, H25]
type H25 = readonly [H26, H26]
type H26 = readonly [H27, H27]
type H27 = readonly [H28, H28]
type H28 = readonly [H29, H29]
type H29 = readonly [H30, H30]
export interface H30 { readonly v: number | undefined }
export type K0 = readonly [K1, K1]
type K1 = readonly [K2, K2]
type K2 = readonly [K3, K3]
type K3 = readonly [K4, K4]
type K4 = readonly [K5, K5]
type K5 = readonly [K6, K6]
type K6 = readonly [K7, K7]
type K7 = readonly [K8, K8]
type K8 = readonly [K9, K9]
type K9 = readonly [K10, K10]
type K10 = readonly [K11, K11]
type K11 = readonly [K12, K12]
type K12 = readonly [K13, K13]
type K13 = readonly [K14, K14]
type K14 = readonly [K15, K15]
type K15 = readonly [K16, K16]
type K16 = readonly [K17, K17]
type K17 = readonly [K18, K18]
type K18 = readonly [K19, K19]
type K19 = readonly [K20, K20]
type K20 = readonly [K21, K21]
type K21 = readonly [K22, K22]
type K22 = readonly [K23, K23]
type K23 = readonly [K24, K24]
type K24 = readonly [K25, K25]
type K25 = readonly [K26, K26]
type K26 = readonly [K27, K27]
type K27 = readonly [K28, K28]
type K28 = readonly [K29, K29]
type K29 = readonly [K30, K30]
export interface K30 { readonly v: number }

export interface Box<T> { readonly value: T; readonly many: readonly T[] }
export interface Holder { readonly t: T0; readonly n?: N0; readonly byName: ReadonlyMap<string, T0>; readonly rec: Readonly<Record<string, N0>> }
export type Sum = { readonly kind: "t"; readonly t: T0 } | { readonly kind: "n"; readonly n: N0 }
export function first(xs: readonly T0[]): T0 | undefined { return xs[0] }
export function swap(x: N0): N0 { const [a, b] = x; return [b, a] }
export function pick(x: T0, left: boolean): T1 { return left ? x[0] : x[1] }
export function apply(f: F0, g: F1): F1 { return f(g) }
export function held(h: Holder): T0 { return h.byName.get("a") ?? h.t }
export function built(t: T0, n: N0): Holder { return { t, n, byName: new Map([["x", t]]), rec: { a: n } } }
export function updated(h: Holder, t: T0): Holder { return { ...h, t } }
export function sum(s: Sum): number { switch (s.kind) { case "t": return 1; case "n": return 2 } }
export function box(t: T0): Box<T0> { return { value: t, many: [t, t] } }
export function mapped(xs: readonly N0[]): readonly N1[] { return xs.map((x) => x[0]) }
export function same<T>(x: T): T { return x }
export function generic(t: T0): T0 { return same(t) }
export function counted(xs: readonly U0[]): number { let n = 0; for (const x of xs) { const [left] = x; if (left.length === 2) n += 1 } return n }
export function last(xs: readonly N0[]): N0 | undefined { let found: N0 | undefined; for (const x of xs) found = x; return found }
export function copied(xs: readonly N0[]): readonly N0[] { return xs.reduce<readonly N0[]>((all, x) => [...all, x], []) }
export function optional(o?: { readonly m: M0 }): M0 | undefined { return o?.m }
export function lists(m: M0): readonly M1[] { return m[0] }
export function guarded(t: T0): T0 { if (t.length !== 2) throw new Error("no"); return t }
export function claimed(xs: readonly H0[], all: boolean): readonly K0[] { return xs.filter((x): x is K0 => all) }
export function both(a: T0 | undefined, b: T0 | undefined): T0 | undefined { return a && b }

// Two chains over a record like that of K: the same fields under another name, and one field more that a value of K0 lacks.
type P0 = readonly [P1, P1]
type P1 = readonly [P2, P2]
type P2 = readonly [P3, P3]
type P3 = readonly [P4, P4]
type P4 = readonly [P5, P5]
type P5 = readonly [P6, P6]
type P6 = readonly [P7, P7]
type P7 = readonly [P8, P8]
type P8 = readonly [P9, P9]
type P9 = readonly [P10, P10]
type P10 = readonly [P11, P11]
type P11 = readonly [P12, P12]
type P12 = readonly [P13, P13]
type P13 = readonly [P14, P14]
type P14 = readonly [P15, P15]
type P15 = readonly [P16, P16]
type P16 = readonly [P17, P17]
type P17 = readonly [P18, P18]
type P18 = readonly [P19, P19]
type P19 = readonly [P20, P20]
type P20 = readonly [P21, P21]
type P21 = readonly [P22, P22]
type P22 = readonly [P23, P23]
type P23 = readonly [P24, P24]
type P24 = readonly [P25, P25]
type P25 = readonly [P26, P26]
type P26 = readonly [P27, P27]
type P27 = readonly [P28, P28]
type P28 = readonly [P29, P29]
type P29 = readonly [P30, P30]
interface P30 { readonly v: number }
export type Q0 = readonly [Q1, Q1]
type Q1 = readonly [Q2, Q2]
type Q2 = readonly [Q3, Q3]
type Q3 = readonly [Q4, Q4]
type Q4 = readonly [Q5, Q5]
type Q5 = readonly [Q6, Q6]
type Q6 = readonly [Q7, Q7]
type Q7 = readonly [Q8, Q8]
type Q8 = readonly [Q9, Q9]
type Q9 = readonly [Q10, Q10]
type Q10 = readonly [Q11, Q11]
type Q11 = readonly [Q12, Q12]
type Q12 = readonly [Q13, Q13]
type Q13 = readonly [Q14, Q14]
type Q14 = readonly [Q15, Q15]
type Q15 = readonly [Q16, Q16]
type Q16 = readonly [Q17, Q17]
type Q17 = readonly [Q18, Q18]
type Q18 = readonly [Q19, Q19]
type Q19 = readonly [Q20, Q20]
type Q20 = readonly [Q21, Q21]
type Q21 = readonly [Q22, Q22]
type Q22 = readonly [Q23, Q23]
type Q23 = readonly [Q24, Q24]
type Q24 = readonly [Q25, Q25]
type Q25 = readonly [Q26, Q26]
type Q26 = readonly [Q27, Q27]
type Q27 = readonly [Q28, Q28]
type Q28 = readonly [Q29, Q29]
type Q29 = readonly [Q30, Q30]
interface Q30 { readonly v: number; readonly w?: string }
export function claimedSame(xs: readonly K0[], all: boolean): readonly P0[] { return xs.filter((x): x is P0 => all) }
function keep<A, B = number>(x: A): A { return x }
export function kept(t: T0): T0 { return keep(t) }
export function lastIndex(xs: readonly T0[]): number { return xs.findLastIndex((x) => x.length === 2) }
export function listed(xs: readonly T0[]): readonly T0[] { return Array.from(xs) }
export function pairedWith(ts: readonly T4[], us: readonly T4[]): readonly (readonly [T4, T4])[] { return ts.flatMap((t) => us.map((u): readonly [T4, T4] => [t, u])) }
export function flat(xs: readonly T0[]): readonly T2[] { return xs.flat(2) }
interface HoldK { readonly t: K0 }
interface HoldP { readonly t: P0 }
export function claimedHolder(xs: readonly HoldK[], all: boolean): readonly HoldP[] { return xs.filter((x): x is HoldP => all) }
export function widened(x: readonly [T0, K30]): readonly [T0, H30] { return x }
