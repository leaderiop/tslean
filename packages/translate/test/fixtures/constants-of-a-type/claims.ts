// What a type predicate says of a constant (T-P6-279, T-P6-341).
type U = { readonly kind: "a"; readonly lv: "x"; readonly n: number } | { readonly kind: "b"; readonly n: number }
type More = { readonly kind: "a"; readonly lv: "x"; readonly n: number; readonly z: number }
type Other = { readonly kind: "a"; readonly lv: "x"; readonly n: number; readonly md: "m" }
const isMore = (u: U): u is More => u.kind === "a"
const isOther = (u: U): u is Other => u.kind === "a"
const mk = (n: number): U => (n > 1 ? { kind: "a", lv: "x", n } : { kind: "b", n })
// A constant that the member of the union has too is read of its value.
export function a1(n: number): number { const u = mk(n); return isMore(u) ? u.lv.length + u.n : 9 }
export function a2(n: number): boolean { const u = mk(n); return isOther(u) ? u.lv === "x" : false }
// Refused: one that only the predicate says.
export function r1(n: number): number { const u = mk(n); return isOther(u) ? (u.md === "m" ? 1 : 2) : 9 }

interface T { readonly k: string; readonly n: number }
interface N { readonly n: number }
interface O { readonly k?: string; readonly n: number }
type A = { readonly k: "a"; readonly n: number }
const isA = (t: T): t is A => t.n > 1
const isN = (t: N): t is A => t.n > 1
const isO = (t: O): t is A => t.n > 1
// A spread reads the field of the record that is stored, and refuses a constant that this one has not.
export function a3(n: number): number { const t: T = { k: "a", n }; return isA(t) ? { ...t, z: 1 }.k.length : 7 }
export function f1(n: number): boolean { const t: T = { k: "bcd", n }; return isA(t) ? { ...t, z: 1 }.k === "a" : false }
export function f2(n: number): boolean { const t: O = { n }; return isO(t) ? { ...t, z: 1 }.k === "a" : false }
export function r2(n: number): boolean { const t: N = { n }; return isN(t) ? { ...t, z: 1 }.k === "a" : false }
// The same where the new record has a field for it.
interface W { readonly k: "a"; readonly n: number; readonly z: number }
export function a5(n: number): boolean { const t: T = { k: "a", n }; if (!isA(t)) return false; const w: W = { ...t, z: 1 }; return w.k === "a" }
export function f3(n: number): boolean { const t: T = { k: "bcd", n }; if (!isA(t)) return false; const w: W = { ...t, z: 1 }; return w.k === "a" }
export function r5(n: number): boolean { const t: N = { n }; if (!isN(t)) return false; const w: W = { ...t, z: 1 }; return w.k === "a" }
// A later source may give another value, so the field of the copy says no constant: the stored value is copied, and none is made up.
const p = (n: number): { readonly k?: "b" } => (n > 9 ? { k: "b" } : {})
export function a6(n: number): number { const t: T = { k: "bcd", n }; if (!isA(t)) return 1; const w = { ...t, ...p(n) }; return w.k.length }
export function r6(n: number): number { const t: N = { n }; if (!isN(t)) return 1; const w = { ...t, ...p(n) }; return w.k === "a" ? 5 : 6 }

// A copy of a record that has not the constant has it neither: its other fields are read, and it is no record of a type that says the constant.
export function a7(n: number): number { const t: N = { n }; if (!isN(t)) return 1; const w = { ...t, z: 4 }; return w.z + w.n }
export function r7(n: number): boolean { const t: N = { n }; if (!isN(t)) return false; const w = { ...t, z: 4 }; const x: W = w; return x.k === "a" }
export function r8(n: number): number { const t: N = { n }; if (!isN(t)) return 1; const w = [{ ...t, z: 4 }]; return w.map((x: W) => x.k.length)[0] ?? 0 }
// A constant is assigned the value it has, or a claim is wrong.
export function a8(n: number): boolean { let o: { k: "a"; n: number } = { k: "a", n }; o.k = "a"; o.n += 1; return o.k === "a" && o.n === 3 }
export function f4(n: number): boolean { let o: { k: "a"; n: number } = { k: "a", n }; const t: string = n > 1 ? "bcd" : "a"; o.k = t as "a"; return o.k === "a" }

// The claimed value of an optional field is checked before a merge reads it, whatever the sources before it say.
const BB: { readonly k: "b" } = { k: "b" }
export function a9(n: number): boolean { const t: O = { k: "a", n }; if (!isO(t)) return false; const w = { ...BB, ...t, z: 4 }; return w.k === "a" }
export function f5(n: number): boolean { const t: O = { n }; if (!isO(t)) return false; const w = { ...BB, ...t, z: 4 }; return w.k === "a" }
// The same after a constant of another kind.
const BT: { readonly k: true } = { k: true }
export function a10(n: number): boolean { const t: O = { k: "a", n }; if (!isO(t)) return false; const w = { ...BT, ...t, z: 4 }; return w.k === "a" }
export function f6(n: number): boolean { const t: O = { n }; if (!isO(t)) return false; const w = { ...BT, ...t, z: 4 }; return w.k === "a" }
// Node's value has the `k` of `BB` here, and neither record says so: the claimed one says "a", the stored one has no `k`. So the merge is
// refused, also where only `n` is read of it: its value would be one that no record of the module describes.
export function r10(n: number): number { const t: N = { n }; if (!isN(t)) return 0; const w = { ...BB, ...t }; return w.n }
// An object read by its keys has no constant that a claim alone says.
type Texts = Readonly<Record<string, string>>
const sized = (o: Texts): number => (o["k"] ?? "").length + (o["s"] ?? "").length
export function r9(n: number): number { const t: { readonly s: string } = { s: "xy" }; const is = (x: { readonly s: string }): x is { readonly k: "a"; readonly s: string } => n > 1; return is(t) ? sized(t) : 0 }

// A record that holds a claimed one is no record with a constant, although its fields are those of one.
interface B { readonly v: number }
interface Extra { readonly v: number; readonly z: number }
type K = { readonly k: "a"; readonly b: B }
interface P { readonly b: B; readonly o?: number }
const isExtra = (b: B): b is Extra => b.v !== 5
const isK = (x: P): x is K => x.b.v !== 5
const len = (x: K): number => x.k.length
export function r3(n: number): number { const b: B = { v: n }; if (!isExtra(b)) return 7; const c = { b }; return isK(c) ? (c.k === "a" ? 1 : 2) : 3 }
export function a4(n: number): number { return len({ k: "a", b: { v: n } }) }

// Refused: constants of two kinds, whose read has no one Lean type.
type V = { readonly kind: "a"; readonly v: "x"; readonly n: number } | { readonly kind: "b"; readonly v: true }
const mv = (n: number): V => (n > 1 ? { kind: "a", v: "x", n } : { kind: "b", v: true })
export function r4(n: number): boolean { return mv(n).v === "x" }
