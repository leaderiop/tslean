/** T-P6-773: a value whose type a test of the body narrowed, used at the wider type the body has for it. */

type Sh = { readonly kind: "c"; readonly r: number } | { readonly kind: "s"; readonly w: number } | { readonly kind: "p" }
type NoS = Exclude<Sh, { readonly kind: "s" }>
type NoC = Exclude<Sh, { readonly kind: "c" }>
type SNU = string | number | undefined
const noS = (n: number): NoS => n > 1 ? { kind: "c", r: n } : { kind: "p" }
const noC = (n: number): NoC => n > 1 ? { kind: "s", w: n } : { kind: "p" }
const area = (s: Sh): number => s.kind === "c" ? s.r : s.kind === "s" ? s.w * 2 : -1
const wide = <S extends Sh>(s: S): Sh => s
export const u1 = (n: number): number => area(wide(noS(n)))
const wideLocal = <S extends Sh>(s: S): number => { const x: Sh = s; return area(x) }
export const u2 = (n: number): number => wideLocal(noS(n))
const wideArg = <S extends Sh>(s: S): number => area(s)
export const u3 = (n: number): number => wideArg(noS(n))
const wideLoop = <S extends Sh>(s: readonly S[]): number => { let t = 0; for (const x of s) t += area(x); return t }
export const u4 = (n: number): number => wideLoop([noS(n), noS(0)])
const fieldOf = <S extends Sh>(s: S): number => s.kind === "c" ? s.r : s.kind === "s" ? s.w * 2 : -1
export const f1 = (n: number): number => fieldOf(noC(n))
export const f2 = (n: number): number => fieldOf(noS(n))
const sw = <S extends Sh>(s: S): number => { switch (s.kind) { case "c": return s.r; case "s": return s.w; default: return -1 } }
export const f3 = (n: number): number => sw(noS(n))
const wt = (x: string | number | boolean): number => typeof x === "string" ? 1 : typeof x === "number" ? 2 : 3
const lit = <T extends { readonly k: string | number | boolean }>(t: T): number => wt(t.k)
export const l1 = (n: number): number => lit({ k: false }) + n
const lits = <T extends { readonly k: string | number | boolean }>(ts: readonly T[]): number => ts.map((t) => wt(t.k))[0] ?? 9
export const l2 = (n: number): number => lits([{ k: 1 as const }]) + n
const ids = <T extends { readonly id: string | number }>(t: T): number => t.id === 1 || t.id === "1" ? 1 : 0
export const l3 = (n: number): number => ids({ id: "1" as const }) + n
const plus = <T extends number | string>(x: T): number => { if (typeof x !== "number") return -1; return x + 1 }
export const p1 = (n: number): number => plus("a") + plus(n)
const pr = (x: string | number): number => typeof x === "string" ? 1 : x
const nt = <T extends SNU>(t: T): number => t !== undefined ? pr(t) : 0
const nu = (n: number): number | undefined => n > 1 ? n : undefined
export const n1 = (n: number): number => nt(nu(n))
const nf = <T extends { readonly a: SNU }>(t: T): number => t.a !== undefined ? pr(t.a) : 0
export const n2 = (n: number): number => nf({ a: nu(n) })
const nc = <T extends { readonly a: SNU }>(t: T | undefined): number => t?.a !== undefined ? 1 : 0
export const n3 = (n: number): number => nc(n > 0 ? { a: nu(n) } : undefined)
const lo = <T extends readonly (number | undefined)[]>(t: T): number => { let c = 0; for (const u of t) c += u === undefined ? 1 : 100; return c }
export const lp = (n: number): number => lo([n, 2])
const tt = <T extends SNU>(t: T): number => t ? pr(t) : 0
export const n4 = (n: number): number => tt(nu(n))
