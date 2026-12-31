/** T-P6-774: what the model does not tell apart. An element of a list of `null` that is there, and one that is out of range. */

type OrNull = readonly (number | null)[]
const nulls = (n: number): readonly null[] => (n > 1 ? [null, null] : [null])
const orNull = <T extends OrNull>(t: T): number => (t[0] === null ? 1 : t[0] === undefined ? 2 : 3)
export const onlyNull = (n: number): number => orNull(nulls(n))

/** Without a type parameter: `null | undefined`, where the value that is there is `null`. */
export const plainNull = (n: number): number => (nulls(n)[0] === null ? 0 : 5)
export const plainNotNull = (n: number): number => (nulls(n)[9] !== null ? 0 : 5)
const nullField = (n: number): { readonly a: null } | undefined => (n > 1 ? { a: null } : undefined)
export const plainChain = (n: number): number => (nullField(n)?.a === null ? 0 : 5)

/** A field that holds only `null`, or a number or `null`, behind `?.`: `null` is there, and `undefined` is the receiver that is absent (T-P6-773). */
type NU = number | null | undefined
interface V { readonly v: NU }
interface OnlyNull { readonly v: null }
const say = (x: NU): number => (x === null ? 1 : x === undefined ? 2 : 3)
const some = (n: number): OnlyNull | undefined => (n > 1 ? { v: null } : undefined)
const handed = <T extends V>(o: T | undefined): number => say(o?.v)
export const chainHanded = (n: number): number => handed(some(n))
const isNull = <T extends { readonly v: number | null }>(o: T | undefined): number => (o?.v === null ? 1 : 0)
export const chainNull = (n: number): number => isNull(some(n))
const isUndefined = <T extends V>(o: T | undefined): number => { const x = o?.v; return x === undefined ? 1 : 0 }
export const chainUndefined = (n: number): number => isUndefined(some(n))
const orNullish = <T extends V>(o: T | null): number => say(o?.v)
export const chainOfNull = (n: number): number => orNullish<OnlyNull>(n > 1 ? { v: null } : null)
const ofIndex = <T extends V>(xs: readonly T[], n: number): number => say(xs[n]?.v)
export const chainIndex = (n: number): number => ofIndex<OnlyNull>([{ v: null }], n)
const ofAt = <T extends V>(xs: readonly T[], n: number): number => say(xs.at(n)?.v)
export const chainAt = (n: number): number => ofAt<OnlyNull>([{ v: null }], n)
const ofFind = <T extends V>(xs: readonly T[], n: number): number => say(xs.find((_, i) => i === n)?.v)
export const chainFind = (n: number): number => ofFind<OnlyNull>([{ v: null }], n)
const ofField = <T extends V>(o: { readonly t?: T }): number => say(o.t?.v)
export const chainField = (n: number): number => ofField<OnlyNull>(n > 1 ? { t: { v: null } } : {})
const eitherNil = <T extends V>(o: T | undefined): number => say(o?.v)
export const chainEither = (n: number): number => eitherNil<{ readonly v: number | null }>(n > 1 ? { v: null } : undefined)
