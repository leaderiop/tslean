// T-P6-139: the type of an alias whose target is a tagged union and a nil, wherever the alias is met.

/** Each of these names an alias declared after it. */
export type Early = { readonly o: Opt; readonly own: Own; readonly place: U | undefined }
export type Again = Paren | undefined
export type Paren = (U) | (Nil | null)
export type Nil = undefined
export type Opt = U | Nil
export type U = { readonly kind: "a"; readonly n: number } | { readonly kind: "b"; readonly s: string }
export type Own = { readonly k: "x"; readonly n: number } | { readonly k: "y"; readonly next: Own } | null
export type OwnAlias = Own
/** An optional field of the alias itself: bare, through another alias, and with `undefined` written out. */
export type Skip = { readonly k: "x"; readonly n?: Skip; readonly m?: SkipAlias; readonly u?: Skip | undefined } | { readonly k: "y" } | undefined
export type SkipAlias = Skip
/** Two aliases, each an optional field of the other, and one in flight through an object type. */
export type Ping = { readonly k: "x"; readonly n?: Pong } | { readonly k: "y" } | undefined
export type Pong = { readonly k: "x"; readonly n?: Ping } | { readonly k: "z" } | undefined
export type Deep = { readonly k: "x"; readonly h: { readonly deep?: Deep } } | { readonly k: "y" } | undefined
/** An optional field at an alias of `undefined` and a type that is no reference has its absence on the flag alone. */
export type MaybeNum = number | undefined
export interface Flat { readonly num?: MaybeNum; readonly u?: Opt; readonly must: MaybeNum }
/** An optional field at an alias of `undefined` and a type with a name of its own is at that name. */
export type Maybe<T> = T | undefined
export type Self = { readonly k: "x"; readonly n?: Maybe<Self> } | { readonly k: "y" }
export type Whole = { readonly k: "x"; readonly n?: MaybeWhole } | { readonly k: "y" }
export type MaybeWhole = Maybe<Whole>
export enum Color { Red = "red", Blue = "blue" }
export type MaybeColor = Color | undefined
export interface Painted { readonly c?: MaybeColor; readonly u?: Maybe<U> }
export type More = Own | { readonly k: "z" } | undefined
export type Many = readonly Own[]
/** Declared after the aliases it names; the nils repeat. */
export type Later = { readonly own: Own; readonly undefTwice: (U | undefined) | null | undefined; readonly nullTwice: (U | null) | undefined | null }
/** Two instances of one generic alias are two unions, each under the alias that adds the nil. */
export type Res<T> = { readonly r: "ok"; readonly v: T } | { readonly r: "no" }
export type NumRes = Res<number> | undefined
export type StrRes = Res<string> | null
/** The target of `Fn` is one node whose type carries the alias `Fn` itself. */
export type Fn = (n: number) => number
export type OptFn = Fn | undefined
export type Flag = { readonly ok: true; readonly v: number } | { readonly ok: false } | undefined

/** An alias of a namespace is not the module's of the same name. */
export namespace Inner {
  export type U = { readonly kind: "z"; readonly q: number } | { readonly kind: "w" }
  export type Opt = U | undefined
}
export type OfInner = Inner.U | undefined

/** Refused with the union they add a nil to, or for their own member. */
export type Fails = { readonly k: "x"; readonly f: symbol } | { readonly k: "y" }
export type OptFails = Fails | undefined
/** An optional field with no alias is stripped, and nothing is left of this one. */
export interface Void { readonly nothing?: undefined }
/** An optional field of the alias in flight that also admits `null`: a missing key and `null` have one flag. */
export type SkipNull = { readonly k: "x"; readonly n?: SkipNull } | { readonly k: "y" } | null
export type SkipBoth = { readonly k: "x"; readonly n?: SkipBoth } | { readonly k: "y" } | null | undefined
export type Bad = { readonly k: "x"; readonly g: symbol } | { readonly k: "y" } | undefined

export const early = (v: Early): boolean => v.o === undefined
export const again = (v: Again): boolean => v === undefined
export const paren = (v: Paren): boolean => v === null
export const opt = (v: Opt): boolean => v === undefined
export const place = (v: U | undefined): boolean => v === undefined
export const plain = (v: U): boolean => v.kind === "a"
export const own = (v: Own): boolean => v === null
export const ownAlias = (v: OwnAlias): boolean => v === null
export const skip = (v: Skip): boolean => v === undefined
export const ping = (v: Ping, w: Pong): boolean => v === undefined && w === undefined
export const deep = (v: Deep): boolean => v === undefined
export const flat = (v: Flat): boolean => v.num === undefined
export const self = (v: Self): string => (v.k === "y" ? "y" : v.n === undefined ? "end" : v.n.k)
export const whole = (v: Whole): string => (v.k === "y" ? "y" : v.n === undefined ? "end" : v.n.k)
export const painted = (v: Painted): boolean => v.c === undefined
/** A read of the field, narrowed, is the alias's union again. */
export const skipNext = (v: Skip): string => (v === undefined || v.k === "y" ? "y" : v.n === undefined ? "end" : v.n.k)
export const more = (v: More): boolean => v === undefined
export const many = (v: Many): number => v.length
export const flag = (v: Flag): boolean => v === undefined
export const later = (v: Later): boolean => v.own === null
export const numRes = (v: NumRes): boolean => v === undefined
export const strRes = (v: StrRes): boolean => v === null
export const optFn = (v: OptFn): boolean => v === undefined
export const inner = (v: Inner.Opt): boolean => v === undefined
export const ofInner = (v: OfInner): boolean => v === undefined
export const optFails = (v: OptFails): boolean => v === undefined
export const skipNull = (v: SkipNull): boolean => v === null
export const skipBoth = (v: SkipBoth): boolean => v === null
export const bad = (v: Bad): boolean => v === undefined
