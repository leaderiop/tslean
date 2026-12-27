// A member with the tags of three unions.
type A = { readonly _tag: "A"; readonly kind: "k1"; readonly ok: true; readonly n: number }
type B = { readonly _tag: "B"; readonly kind: "k2"; readonly s: string }
type C = { readonly kind: "k1b"; readonly ok: false }
type D = { readonly ok: false; readonly z: number }
const mk = (n: number): A => ({ _tag: "A", kind: "k1", ok: true, n })
export const u1 = (n: number): A | B => (n > 0 ? mk(n) : { _tag: "B", kind: "k2", s: "abc" })
export const u2 = (n: number): A | C => (n > 0 ? mk(n) : { kind: "k1b", ok: false })
export const u3 = (n: number): A | D => (n > 0 ? mk(n) : { ok: false, z: 4 })
const use = (a: A): number => a.n + a._tag.length + a.kind.length + (a.ok ? 1 : 0)
export function r1(n: number): number { const v = u1(n); return v._tag === "A" ? use(v) : v.s.length }
export function r2(n: number): number { const v = u2(n); return v.kind === "k1" ? use(v) + v.n : 5 }
export function r3(n: number): number { const v = u3(n); return v.ok ? use(v) + v.n + v.kind.length : v.z }
export function r4(n: number): number { const v = u2(n); if (v.kind !== "k1") return 0; const w: A | D = v; const x: A | B = v; return use(w) + use(x) }
