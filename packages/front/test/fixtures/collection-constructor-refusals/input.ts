// T-BLT-24: constructor calls the forms must refuse by kind (C03.22, C03.23, C03.26). Type-valid TypeScript; each
// export is one case of packages/front/test/collection-constructor-refusals.test.ts.

export type Lit = "a" | "b"

// C03.22: the constructed type is one the mapper refuses (a `string | number` key).
export const mapWiderKeyEmpty = (): number => new Map<string | number, number>().size
export const mapWiderKeyCopy = (m: ReadonlyMap<string, number>): number => new Map<string | number, number>(m).size

// C03.23: an array whose element type is not the constructed Set's.
export const setOptionalFromNums = (nums: readonly number[]): number => new Set<number | undefined>(nums).size
export const setStringFromLits = (xs: readonly Lit[]): number => new Set<string>(xs).size

// C03.26: no type arguments, so the constructed type is unmapped (`Map<any, any>`): the reason names the argument.
export const mapFromNull = (): number => new Map(null).size
export const mapFromUndefined = (): number => new Map(undefined).size
export const setFromNull = (): number => new Set(null).size
export const mapFromSetValue = (s: ReadonlySet<readonly [string, number]>): number => new Map(s).size

// Still modelled: an array of the constructed Set's own element type.
export const setFromNums = (nums: readonly number[]): number => new Set<number>(nums).size
