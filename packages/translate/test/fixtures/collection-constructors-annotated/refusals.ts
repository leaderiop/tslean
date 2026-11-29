// T-BLT-25 (C03.24): enum and literal-union keys of a Map are a deliberate limit, refused by kind (EL-COMP-016).
// The TSIR `map` type keys by a primitive (`isMapKey`): a Map type keyed by an enum is refused where it is mapped
// (TSL-E113), and the entries constructor whose result is such a Map is refused TSL-E205 (its result maps to no TSIR
// type). A Set of a literal union is modelled (`Set.new:array`; the elements are the strings the union names).
export enum Color { Red = "red", Green = "green" }
export type Dir = "up" | "down"
export const enumEntries = (xs: [Color, number][]): number => new Map(xs).size
export const literalEntries = (xs: [Dir, number][]): number => new Map(xs).size
export const enumEmpty = (): number => new Map<Color, number>().size
