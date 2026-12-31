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
