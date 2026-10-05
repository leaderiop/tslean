// Fixtures for packages/front/test/lowering-catalogue-mutants.test.ts (T-BLT-05, the T-BLT-03 surviving mutants).
// Every binding is lowered on its own by name; nothing here is a program to extract.

// R2: `Object.is` is the library's own, by resolved origin, whatever the callee spells.
const ObjectAlias = Object
export const aliasedObjectIs = (a: number, b: number) => ObjectAlias.is(a, b)
const is = Object.is
export const detachedObjectIs = (a: number, b: number) => is(a, b)
export const shadowedObjectIs = (Object: { is(a: number, b: number): boolean }, a: number, b: number) => Object.is(a, b)
export const plainObjectIs = (a: number, b: number) => Object.is(a, b)

// R11: calls on library origins outside the catalogue's id grammar.
export const parseIntCall = (s: string) => parseInt(s)
export const canonicalLocales = () => Intl.getCanonicalLocales("en")
export const globalThisParse = (s: string) => globalThis.parseInt(s)

// R15: an alias of `number | undefined` is not a declared record, union or enum.
type MaybeNum = number | undefined
export const sortMaybe = (xs: MaybeNum[]) => xs.sort()
export const sortNum = (xs: number[]) => xs.sort()
