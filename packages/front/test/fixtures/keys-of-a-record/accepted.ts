/** T-P6-786: `Object.keys` and `Object.values` of a string-keyed plain object, and `Object.hasOwn` of one that was made here. */

type Counts = Record<string, number>
interface Point { readonly x: number }

export const keys = (counts: Counts): readonly string[] => Object.keys(counts)
export const values = (counts: Counts): readonly number[] => Object.values(counts)
export const keysOfSignature = (counts: { readonly [key: string]: number }): readonly string[] => Object.keys(counts)
export const keysOfField = (held: { readonly counts: Counts }): readonly string[] => Object.keys(held.counts)
export const keysOfUnknowns = (record: Record<string, unknown>): readonly string[] => Object.keys(record)
export const valuesOfUnknowns = (record: Record<string, unknown>): readonly unknown[] => Object.values(record)
export const valuesOfPoints = (record: Record<string, Point>): readonly Point[] => Object.values(record)
export const valuesOfOptional = (record: Record<string, number | undefined>): readonly (number | undefined)[] => Object.values(record)
export const readEach = (counts: Counts): number => { let sum = 0; for (const key of Object.keys(counts)) sum += counts[key] ?? 0; return sum }


/* A read by a key of the same object asks nothing of its prototype; one by a key of another object, or by another text, does. */
export const readInCallback = (counts: Counts): readonly number[] => Object.keys(counts).map((key) => counts[key] ?? 0)
export const readOther = (counts: Counts, other: Counts): number => { let sum = 0; for (const key of Object.keys(other)) sum += counts[key] ?? 0; return sum }
export const readChanged = (counts: Counts): number => { let sum = 0; for (let key of Object.keys(counts)) { key = key + "x"; sum += counts[key] ?? 0 } return sum }
export const readByValue = (names: Readonly<Record<string, string>>): readonly boolean[] => Object.values(names).map((name) => names[name] === undefined)

const TABLE: Readonly<Counts> = { a: 1, b: 2 }
export const ownOfCall = (pairs: readonly (readonly [string, number])[], key: string): boolean => Object.hasOwn(Object.fromEntries(pairs), key)
export const ownOfLocal = (key: string): boolean => { const counts: Counts = { a: 1, b: 2 }; return Object.hasOwn(counts, key) }
export const ownOfPairs = (pairs: readonly (readonly [string, number])[], key: string): boolean => { const counts: Counts = Object.fromEntries(pairs); return Object.hasOwn(counts, key) }
export const ownOfConstant = (key: string): boolean => Object.hasOwn(TABLE, key)
export const ownThenRead = (key: string): number => { const counts: Counts = { a: 1 }; return Object.hasOwn(counts, key) ? (counts[key] ?? 0) + Object.keys(counts).length + Object.values(counts).length + Object.entries(counts).length : -1 }
export const ownInCallback = (names: readonly string[]): readonly string[] => { const counts: Counts = { a: 1 }; return names.filter((name) => Object.hasOwn(counts, name)) }
export const ownOfEither = (first: boolean, key: string): boolean => { let counts: Counts = { a: 1 }; if (first) counts = { b: 1 }; return Object.hasOwn(counts, key) }
