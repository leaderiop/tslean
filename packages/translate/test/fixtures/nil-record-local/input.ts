/** T-P6-788: a string-keyed plain object that holds only nils, in a local and where it is written. */

type Maybe = Record<string, number | undefined>
type Nullable = Record<string, number | null>
type Nils = Record<string, number | null | undefined>

const size = (object: Readonly<Record<string, unknown>>): number => Object.entries(object).length

export const undefinedValue = (n: number): number => { const held: Maybe = { a: undefined }; return Object.entries(held).length + n }
export const nullValue = (n: number): number => { const held: Nullable = { a: null }; return Object.entries(held).length + n }
export const bothNils = (n: number): number => { const held: Nils = { a: undefined, b: null }; return Object.entries(held).length + n }
export const twoKeys = (n: number): number => { const held: Maybe = { a: undefined, b: undefined }; return Object.entries(held).length + n }
export const cast = (n: number): number => { const held = { a: undefined } as Maybe; return Object.entries(held).length + n }
export const readAbsent = (n: number): number => { const held: Maybe = { a: undefined }; return held["b"] === undefined ? n : 0 }
export const readHeld = (n: number): number => { const held: Maybe = { a: undefined }; return held["a"] === undefined ? n : 0 }
export const writtenAgain = (n: number): number => { let held: Maybe = { a: undefined }; if (n > 1) held = { b: undefined, c: undefined }; return Object.entries(held).length + n }
export const conditional = (n: number): number => { const held: Maybe = n > 1 ? { a: undefined } : { b: undefined, c: undefined }; return Object.entries(held).length + n }
export const optional = (n: number): number => { const held: Maybe | undefined = n > 1 ? { a: undefined } : undefined; return held === undefined ? n : Object.entries(held).length }
export const nested = (n: number): number => { const held: Record<string, Maybe> = { a: { b: undefined } }; return Object.entries(held).length + n }
export const inArray = (n: number): number => { const held: Maybe[] = [{ a: undefined }]; return held.length + n }
export const inMap = (n: number): number => { const held = new Map<string, Maybe>([["a", { a: undefined }]]); return held.size + n }
export const listed = (n: number): number => { const held: Maybe = { a: undefined }; const entries = Object.entries(held); return entries.length + n }

/* No local: the object is only read where it is written. */
export const readInPlace = (n: number): number => Object.entries({ a: undefined } as Maybe).length + n
export const keyInPlace = (n: number): number => (({ a: undefined } as Maybe)["b"] === undefined ? n : 0)
export const iterated = (n: number): number => { let sum = n; for (const entry of Object.entries({ a: undefined } as Maybe)) sum += entry[0].length; return sum }
export const entriesOfOne = (n: number): number => { const held = Object.entries({ a: undefined } as Maybe); return held.length + n }
export const entriesOfTwo = (n: number): number => { const held = Object.entries<number | undefined>(n > 1 ? { a: undefined } as Maybe : { b: undefined, c: undefined } as Maybe); return held.length + n }
export const takenFromMap = (n: number): number => { const held = new Map<string, Maybe>([["a", { a: undefined }]]).get("a"); return held === undefined ? n : n + 1 }

/* One value of a known type names it, and so does an empty map with its own type: nothing is written. */
export const known = (n: number): number => { const held: Maybe = { a: undefined, b: n }; return Object.entries(held).length + n }
export const knownRecord = (n: number): number => { const held: Record<string, number> = { a: n }; return Object.entries(held).length + n }
export const knownPairs = (n: number): number => { const held: Record<string, number> = Object.fromEntries([["a", n]]); return size(held) + n }
export const emptyMap = (n: number): number => { const held = new Map<string, number>(); return held.size + n }

/* A function that gives a nil holds nothing but the nil, and its text already names the type: the type is written a second time, which Lean accepts. */
export const givesNil = (n: number): number => { const held: Record<string, () => number | undefined> = { a: () => undefined }; return Object.entries(held).length + n }
