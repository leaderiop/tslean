// Predicates that claim another variant than the value is, or a tag that the variant does not say.
type S = { readonly ok: true; readonly v: number }
type F = { readonly ok: false; readonly e: string; readonly kind: "io" }
type G = { readonly kind: "net"; readonly n: number }
type L = { readonly ok: false; readonly e: string; readonly kind: "io" | "net" }
// A third property: the variant holds `"x" | "y"`, the member claimed says `"x"`, by which a third union tells it apart.
type X = { readonly ok: false; readonly kind: "io"; readonly at: "x" }
type XY = { readonly ok: false; readonly kind: "io"; readonly at: "x" | "y" }
export const byAt = (n: number): X | { readonly at: "z"; readonly n: number } => (n > 1 ? { ok: false, kind: "io", at: "x" } : { at: "z", n })
export const byKindOf = (n: number): X | G => (n > 1 ? { ok: false, kind: "io", at: "x" } : { kind: "net", n })
const either = (n: number): S | XY => (n > 1 ? { ok: true, v: n } : { ok: false, kind: "io", at: "y" })
const isX = (v: S | XY): v is X => !v.ok
export function third(n: number): number { const v = either(n); return isX(v) ? v.at.length : 0 }
type One = { readonly code: "1"; readonly kind: "2"; readonly n: number }
type Two = { readonly code: "2"; readonly kind: "1" }
type All = One | Two | { readonly code: "3"; readonly kind: "1" }
type Pair = One | Two
export const q = (n: number): F | G => (n > 1 ? { ok: false, e: "e", kind: "io" } : { kind: "net", n })
const loose = (n: number): S | L => (n > 1 ? { ok: true, v: n } : { ok: false, e: "abc", kind: "net" })
const isF = (v: S | L): v is F => !v.ok
export function claimed(n: number): number { const v = loose(n); return isF(v) ? v.kind.length : 0 }
export function claimedE(n: number): number { const v = loose(n); return isF(v) ? v.e.length : 0 }
const h3: { readonly a: All } = { a: { code: "3", kind: "1" } }
const h1: { readonly a: All } = { a: { code: "1", kind: "2", n: 5 } }
const three: All = h3.a
const one: All = h1.a
const wrong = (a: All): a is Pair => a.code.length > 0
const wrongs = (a: readonly All[]): a is readonly Pair[] => a.length > 0
const byKind = (p: Pair): number => (p.kind === "2" ? p.n : 7)
const a3: readonly All[] = [three]
const a1: readonly All[] = [one]
export const wrongUnion: number = wrong(three) ? byKind(three) : 77
export const rightUnion: number = wrong(one) ? byKind(one) : 77
export const wrongList: number = wrongs(a3) ? a3.map(byKind).length : 77
export const rightList: number = wrongs(a1) ? a1.map(byKind).length : 77
