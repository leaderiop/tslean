/** T-P6-792: what is refused by name of a value that may be `null` or `undefined`, whether it is read from a list or held by a parameter. */

export const typeOfElement = (xs: readonly (number | null)[]): boolean => typeof xs[0] === "number"
export const typeOfHeld = (value: number | null | undefined): boolean => typeof value === "number"
export const equalElement = (xs: readonly (number | null)[], n: number): boolean => xs[0] === n
export const equalHeld = (value: number | null | undefined, n: number): boolean => value === n
/* A member that is only `null` has no option to keep the two nils in. */
export const onlyNull = (t: readonly [null, number] | undefined): number => (t?.[0] === null ? 1 : 0)
/* A field that may be `null`, read through an optional chain (T-P6-56). */
export const chainedField = (o: { readonly a: number | null } | undefined): number => (o?.a === null ? 1 : 0)
/* A generic read that keeps `undefined` beside `T`, at a `T` that may be `null`: the front end refuses the instance. */
const got = <T>(m: ReadonlyMap<string, T>, k: string): T | undefined => m.get(k)
export const genericGet = (m: ReadonlyMap<string, number | null>): number => (got<number | null>(m, "a") === null ? 1 : 0)
/* A property of an object with text keys that is narrowed to one nil: refused as every narrowed property is. */
export const narrowedKey = (r: Readonly<Record<string, number | null | undefined>>): boolean => r["a"] === null && r["a"] !== undefined
