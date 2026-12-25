// T-P6-186: maps keyed by a string enum and by a literal union, which T-BLT-25 (C03.24) had refused by kind: the keys are
// the strings the enum or the union names, as the elements of a set of them are.
export enum Color { Red = "red", Green = "green" }
export type Dir = "up" | "down"
export const enumEntries = (xs: [Color, number][]): number => new Map(xs).size
export const literalEntries = (xs: [Dir, number][]): number => new Map(xs).size
export const enumEmpty = (): number => new Map<Color, number>().size
