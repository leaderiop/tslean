// T-P6-139: a type alias whose target is a tagged union and `undefined`, `null` or both. A value of the alias is an option
// of the union, as the same type written in place is, whether the alias adds the nil to another alias or spells the members.

/** Declared before the aliases it names. */
export interface Holder {
  readonly u: OptU
  readonly own: Own
  readonly w?: OptU
}
export type OptU = U | undefined
export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type NullU = U | null
export type BothU = U | null | undefined
/** An alias of an alias with a nil, alone and with the other nil. */
export type Chain = OptU
export type Mid = OptU | null
/** The members are spelled by the alias itself. */
export type Own = { readonly k: "x"; readonly n: number } | { readonly k: "y"; readonly s: string } | undefined
export type OwnBoth = Own | null
/** Recursive through itself, and through the alias it adds the nil to. */
export type Tree = { readonly t: "leaf"; readonly v: number } | { readonly t: "node"; readonly l: Tree; readonly r: Tree } | null
/** Recursive through an optional field of the alias itself: the key may be missing, or present with the alias's `undefined`. */
export type Link = { readonly k: "x"; readonly n?: Link } | { readonly k: "y" } | undefined
/** Recursive through an optional field at a generic alias that adds `undefined`: in place, and through an alias of it. */
export type Maybe<T> = T | undefined
export type Self = { readonly k: "x"; readonly n?: Maybe<Self> } | { readonly k: "y" }
export type Whole = { readonly k: "x"; readonly n?: MaybeWhole } | { readonly k: "y" }
export type MaybeWhole = Maybe<Whole>
export type OptList = List | undefined
export type List = { readonly c: "last"; readonly v: number } | { readonly c: "cons"; readonly v: number; readonly rest: OptList }

export const undefOf = (u: OptU): boolean => u === undefined
export const nullOf = (u: NullU): boolean => u === null
export const bothUndef = (u: BothU): boolean => u === undefined
export const bothNull = (u: BothU): boolean => u === null
export const chainUndef = (u: Chain): boolean => u === undefined
export const midUndef = (u: Mid): boolean => u === undefined
export const midNull = (u: Mid): boolean => u === null
export const ownUndef = (u: Own): boolean => u === undefined
export const ownBothUndef = (u: OwnBoth): boolean => u === undefined
export const ownBothNull = (u: OwnBoth): boolean => u === null
export const inPlace = (u: U | undefined): boolean => u === undefined

export const optTag = (u: OptU): string | undefined => u?._tag
export const nullTag = (u: NullU): string | undefined => u?._tag
export const bothTag = (u: BothU): string | undefined => u?._tag
export const ownTag = (u: Own): string | undefined => u?.k

/** Narrowed, the value is the union itself, which a function of `U` takes. */
export const tagOf = (u: U): string => (u._tag === "A" ? "a" : u.b)
export const narrowed = (u: OptU): string => (u === undefined ? "none" : tagOf(u))
export const relayed = (u: U | undefined): string => narrowed(u)
export const ownText = (u: Own): string => (u === undefined ? "none" : u.k === "x" ? "x" : u.s)

export const optOf = (n: number): OptU => (n > 0 ? { _tag: "A", a: n } : undefined)
export const nullUOf = (n: number): NullU => (n > 0 ? { _tag: "B", b: "bee" } : null)
export const bothOf = (n: number): BothU => {
  if (n > 0) return { _tag: "A", a: n }
  if (n === 0) return null
  return undefined
}
export const ownOf = (n: number): Own => (n > 0 ? { k: "x", n } : undefined)

export const fieldUndef = (h: Holder): boolean => h.u === undefined
export const fieldOwn = (h: Holder): boolean => h.own === undefined
export const fieldOptional = (h: Holder): boolean => h.w === undefined

export function sum(t: Tree): number {
  if (t === null) return 0
  return t.t === "leaf" ? t.v : sum(t.l) + sum(t.r)
}
export const linkUndef = (x: Link): boolean => x === undefined
export const linkNext = (x: Link): string => {
  if (x === undefined) return "none"
  if (x.k === "y") return "y"
  return x.n === undefined ? "end" : x.n.k
}
export function linkLength(x: Link): number {
  if (x === undefined) return 0
  return x.k === "y" ? 1 : 1 + linkLength(x.n)
}
/** Built with the key missing, present, and present with `undefined`. */
export function linkBuilt(n: number): string {
  const missing: Link = { k: "x" }
  const present: Link = { k: "x", n: { k: "y" } }
  const undef: Link = { k: "x", n: undefined }
  return linkNext(n > 0 ? missing : n === 0 ? present : undef)
}
export const selfNext = (x: Self): string => (x.k === "y" ? "y" : x.n === undefined ? "end" : x.n.k)
export function selfLength(x: Self): number {
  if (x.k === "y") return 1
  return x.n === undefined ? 1 : 1 + selfLength(x.n)
}
/** Built around a value of the union, and without the key. */
export function selfBuilt(x: Self): string {
  const missing: Self = { k: "x" }
  const present: Self = { k: "x", n: x }
  return selfNext(missing) + selfNext(present)
}
/** The narrowed field is a `Whole`, which a function of `Whole` takes. */
export const wholeTag = (x: Whole): string => x.k
export const wholeNext = (x: Whole): string => (x.k === "y" ? "y" : x.n === undefined ? "end" : wholeTag(x.n))
export function wholeBuilt(x: Whole): string {
  const missing: Whole = { k: "x" }
  const present: Whole = { k: "x", n: x }
  return wholeNext(missing) + wholeNext(present)
}
export function total(l: OptList): number {
  if (l === undefined) return 0
  return l.c === "last" ? l.v : l.v + total(l.rest)
}
