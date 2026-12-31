/** T-P6-773: an option of a union of kinds whose payload a test or a type predicate narrowed, used at the wider type the body has for it. */

type A = string | number | boolean | undefined
type NU = number | null | undefined
const pr = (x: number | boolean | undefined): number => x === undefined ? 1 : typeof x === "boolean" ? 2 : x
const sn = (n: number): string | number | undefined => n > 20 ? undefined : n > 1 ? "a" : n
const notS = <T extends A>(t: T): number => { if (typeof t === "string") return 50; return pr(t) }
export const a1 = (n: number): number => notS(sn(n))
const notSf = <T extends { readonly a: A }>(t: T): number => { if (typeof t.a === "string") return 50; return pr(t.a) }
export const a2 = (n: number): number => notSf({ a: sn(n) })
const notSt = <T extends readonly [A]>(t: T): number => { if (typeof t[0] === "string") return 50; return pr(t[0]) }
const tp = (n: number): readonly [string | number | undefined] => [sn(n)]
export const a3 = (n: number): number => notSt(tp(n))
const notSl = <T extends A>(t: T): number => { if (typeof t === "string") return 50; const u: number | boolean | undefined = t; return u ? 7 : pr(u) }
export const a4 = (n: number): number => notSl(sn(n))
const notSe = <T extends A>(t: T): number => { if (typeof t === "string") return 50; return t === undefined ? 3 : t === true ? 4 : pr(t) }
export const a5 = (n: number): number => notSe(sn(n))
type Sh = { readonly k: "c"; readonly r: number } | { readonly k: "s"; readonly w: number } | { readonly k: "p" }
const area = (s: Sh | undefined): number => s === undefined ? -5 : s.k === "c" ? s.r : s.k === "s" ? s.w * 2 : -1
const cp = (n: number): { readonly k: "c"; readonly r: number } | { readonly k: "p" } | undefined => n > 20 ? undefined : n > 1 ? { k: "c", r: n } : { k: "p" }
const notC = <T extends Sh | undefined>(t: T): number => { if (t?.k === "c") return 50; return area(t) }
export const a6 = (n: number): number => notC(cp(n))
const isNil = (x: NU): x is undefined => x === undefined
const nu = (n: number): number | undefined => n > 1 ? n : undefined
const both = (x: NU): number => x === undefined ? 1 : x === null ? 2 : x
const pn = <T extends NU>(t: T): number => isNil(t) ? both(t) : 9
export const b2 = (n: number): number => pn(nu(n))
const isNone = (x: NU): x is null | undefined => x === null || x === undefined
const pm = <T extends NU>(t: T): number => isNone(t) ? both(t) + 20 : 9
export const b3 = (n: number): number => pm(nu(n)) + pm(n)
const isB = (x: A): x is boolean | undefined => typeof x === "boolean" || x === undefined
const pb = <T extends A>(t: T): number => isB(t) ? pr(t) : 9
export const b4 = (n: number): number => pb(sn(n))
const eqn = <T extends A | null>(t: T): number => { if (t === undefined) return 3; return t === null ? 4 : typeof t === "string" ? 5 : pr(t) }
export const d1 = (n: number): number => eqn(sn(n)) + eqn(n)
const eqm = <T extends A>(t: T): number => { if (typeof t === "boolean") return 0; return t === undefined ? 3 : t === "a" ? 4 : t === 1 ? 6 : 7 }
export const d2 = (n: number): number => eqm(sn(n))
const tru = <T extends { readonly a: A }>(t: T): number => { if (typeof t.a === "string") return 50; return t.a ? 1 : typeof t.a === "number" ? 2 : typeof t.a === "undefined" ? 3 : 4 }
export const d3 = (n: number): number => tru({ a: sn(n) }) + tru({ a: n })
const land = <T extends { readonly a: A }>(t: T): number => { if (typeof t.a === "string") return 50; return t.a && t.a !== 5 ? 1 : 2 }
export const d4 = (n: number): number => land({ a: sn(n) }) + land({ a: n })
const nums = (t: readonly (number | undefined)[]): t is readonly number[] => t.every((x) => x !== undefined)
const claimedList = <T extends readonly (number | undefined)[]>(t: T): number => nums(t) ? t.length : -3
export const b5 = (n: number): number => claimedList([n]) + claimedList([n > 1 ? n : undefined])
/** The claim is false of a text, so the model fails there. */
const lies = (x: A): x is number | boolean | undefined => x !== "zz"
const kindOf = (x: number | boolean | undefined): number => x === undefined ? 1 : typeof x === "boolean" ? 2 : 3
const pl = <T extends A>(t: T): number => lies(t) ? kindOf(t) : 9
export const lied = (n: number): number => pl(sn(n))
