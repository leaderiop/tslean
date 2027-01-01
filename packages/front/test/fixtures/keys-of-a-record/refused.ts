/** T-P6-786: what stays refused. A key that is not enumerable is an own key that `Object.hasOwn` sees, and no other of the four calls. */

type Counts = Record<string, number>
interface Point { readonly x: number }

const GIVEN: Readonly<Counts> = { a: 1 }
export const given = (): Readonly<Counts> => GIVEN
const read = (counts: Counts): number => counts["a"] ?? 0
const made = (): Counts => ({ a: 1 })

export const ofParameter = (counts: Counts, key: string): boolean => Object.hasOwn(counts, key)
export const ofField = (held: { readonly counts: Counts }, key: string): boolean => Object.hasOwn(held.counts, key)
export const ofElement = (all: readonly Counts[], key: string): boolean => all.some((counts) => Object.hasOwn(counts, key))
export const ofReturned = (key: string): Counts => { const counts: Counts = { a: 1 }; return Object.hasOwn(counts, key) ? counts : {} }
export const ofAlias = (key: string): boolean => { const counts: Counts = { a: 1 }; const other = counts; return Object.hasOwn(counts, key) && other["a"] === 1 }
export const ofPassed = (key: string): boolean => { const counts: Counts = { a: 1 }; return Object.hasOwn(counts, key) && read(counts) === 1 }
export const ofKept = (key: string): { readonly counts: Counts } => { const counts: Counts = { a: 1 }; return Object.hasOwn(counts, key) ? { counts } : { counts: {} } }
export const ofReassigned = (given: Counts, key: string): boolean => { let counts: Counts = { a: 1 }; if (key === "b") counts = given; return Object.hasOwn(counts, key) }
/* A parameter and the variable of a loop have a value from outside, whatever is assigned to them later (T-P6-843). */
export const ofParameterWritten = (counts: Counts, key: string): boolean => { if (key === "b") counts = { a: 1 }; return Object.hasOwn(counts, key) }
export const ofLoopWritten = (all: readonly Counts[], key: string): number => { let n = 0; for (let counts of all) { if (Object.hasOwn(counts, key)) n += 1; counts = { a: 1 } } return n }
/* The code of a caller can define a key that is not enumerable. */
export const ofHandedOut = (f: (counts: Counts) => number, key: string): boolean => { const counts: Counts = { a: 1 }; return f(counts) > 0 && Object.hasOwn(counts, key) }
export const ofGivenConstant = (key: string): boolean => Object.hasOwn(GIVEN, key)
export const ofResult = (key: string): boolean => Object.hasOwn(made(), key)
export const ofCast = (key: string): boolean => Object.hasOwn({ a: 1 } as Counts, key)
export const ofPoint = (point: Point, key: string): boolean => Object.hasOwn(point, key)
export const keysOfPoint = (point: Point): readonly string[] => Object.keys(point)
export const valuesOfPoint = (point: Point): readonly number[] => Object.values(point)
export const hidden = (key: string): boolean => { const counts: Counts = { a: 1 }; Object.defineProperty(counts, "hid", { value: 9, enumerable: false }); return Object.hasOwn(counts, key) }

/* A key deleted in the loop over `Object.keys`: a read of it would go to the prototype. */
export const deletedKey = (d: Record<string, number>): number => { let n = 0; for (const k of Object.keys(d)) { delete d[k]; n += d[k] ?? 0 } return n }
export const deletedByAlias = (d: Record<string, number>): number => { const same = d; let n = 0; for (const k of Object.keys(d)) { delete same[k]; n += d[k] ?? 0 } return n }
const drop = (d: Record<string, number>, k: string): void => { delete d[k] }
export const deletedByCall = (d: Record<string, number>): number => { let n = 0; for (const k of Object.keys(d)) { drop(d, k); n += d[k] ?? 0 } return n }

/* A constant that is another name of one, which is only read under this name. */
const NAMED: Readonly<Record<string, number>> = { a: 1 }
const RENAMED: Readonly<Record<string, number>> = NAMED
export const ofConstantAlias = (key: string): boolean => Object.hasOwn(RENAMED, key)
