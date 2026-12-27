// A constant where the type of a read, or of a place, asks the record for all its fields.
type A = { readonly k: "a"; readonly n: number }
type O = { readonly k?: string; readonly n: number }

// The checker leaves `never` of a constant that is no other literal: the read is at the type the constant is declared at.
export function never(n: number): number { const a: A = { k: "a", n }; if (a.k !== "a") { const s: string = a.k; return s.length + 7 } return 2 }

// The constant is written into the optional field of a wider record, at any depth: it is no key that is missing.
const wider = (a: A): O => a
const list = (xs: readonly A[]): readonly O[] => xs
const item = (a: A): readonly O[] => [a]
const held = (a: { readonly q: A }): { readonly q: O } => a
export function direct(n: number): number { return wider({ k: "a", n }).k === "a" ? 1 : 2 }
export function listed(n: number): number { return list([{ k: "a", n }]).filter((x) => x.k === "a").length }
export function asItem(n: number): number { return item({ k: "a", n }).filter((x) => x.k === "a").length }
export function nested(n: number): number { return held({ q: { k: "a", n } }).q.k === "a" ? 1 : 2 }

// A record with two constants is a variant of a union by each: a read by a key of a union is told by the tag of the field's own union.
type K = "a" | "b"
type P = { readonly c: "x"; readonly d: "p"; readonly n: number }
type Q = { readonly c: "y"; readonly d: "q"; readonly n: number }
type R = { readonly d: "r"; readonly s: string }
const byC = (n: number): P | Q => (n > 1 ? { c: "x", d: "p", n } : { c: "y", d: "q", n })
const byD = (n: number): P | R => (n > 1 ? { c: "x", d: "p", n } : { d: "r", s: "abc" })
const key = (n: number): K => (n > 5 ? "a" : "b")
const ofC = (k: K, n: number): number => { const t: { readonly a: P | Q; readonly b: P | Q } = { a: byC(n), b: byC(n - 1) }; return t[k].c === "x" ? t[k].n + 100 : t[k].n }
const ofD = (k: K, n: number): number => { const t: { readonly a: P | R; readonly b: P | R } = { a: byD(n), b: byD(n - 1) }; return t[k].d === "p" ? t[k].n : -1 }
const variantBeside = (k: K, n: number): number => { const t: { readonly a: P; readonly b: P | Q } = { a: { c: "x", d: "p", n }, b: byC(n) }; return t[k].c === "x" ? t[k].n : -1 }
const mayBeAbsent = (k: K, n: number): number => { const t: { readonly a: P | undefined; readonly b: P | R | undefined } = { a: n > 0 ? { c: "x", d: "p", n } : undefined, b: n > 0 ? byD(n) : undefined }; return t[k] === undefined ? 0 : t[k].d === "p" ? t[k].n : -1 }
const twoUnions = (k: K, n: number): number => { const t: { readonly a: P | Q; readonly b: P | R } = { a: byC(n), b: byD(n) }; const u = t[k]; return u.d === "p" ? 1 : u.d === "q" ? 2 : 3 }
export function keyOfC(n: number): number { return ofC(key(n), n) }
export function keyOfD(n: number): number { return ofD(key(n), n) }
export function keyOfVariant(n: number): number { return variantBeside(key(n), n) }
export function keyOfAbsent(n: number): number { return mayBeAbsent(key(n), n) }
export function keyOfTwoUnions(n: number): number { return twoUnions(key(n), n) }

// A list of records at a list of a union of classes: the variant is the one that the tag of that union names, not another constant.
class OfP { readonly c = "x"; readonly d = "p"; readonly n: number = 1 }
class OfX { readonly d = "x"; readonly n: number = 1 }
const classes = (xs: readonly P[]): readonly (OfP | OfX)[] => xs
export function asClass(n: number): number { return classes([{ c: "x", d: "p", n }]).filter((x) => x.d === "p").length }
