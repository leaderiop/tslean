// T-P6-355: `Array.from` reads an object by index below its `length`, through a name.
type Len = { readonly length: number }
type Two = { length: number; 0?: number | undefined; 1?: number | undefined }
interface Few { readonly v: number }
interface More { readonly v: number; readonly k?: string }

// --- accepted: the object was made here with the keys of its type -----------------------------------------------------------
export const viaName = (n: number): number[] => { const o = { length: n }; return Array.from(o, () => 0) }
export const viaIndex = (n: number): number[] => { const o = { length: n, 1: 8 }; return Array.from(o, (x: number | undefined) => x ?? -1) }
export const viaOptional = (n: number): number[] => { const o: Two = { length: n, 1: 5 }; return Array.from(o, (x) => x ?? -1) }
export const withoutFunction = (n: number): (number | undefined)[] => { const o: Two = { length: n, 0: 4 }; return Array.from(o) }
const THREE = { length: 3 }
export const viaConstant = (): number[] => Array.from(THREE, (_, i) => i)
const made = (n: number): Len => ({ length: n })
export const viaResult = (n: number): number[] => Array.from(made(n), (_, i) => i)
export const viaSecondName = (n: number): number[] => { const o = { length: n }; const p = o; return Array.from(p, (_, i) => i) }
export const viaChoice = (b: boolean, n: number): number[] => { const o = b ? { length: n } : { length: 2 }; return Array.from(o, (_, i) => i) }
export const viaSpread = (n: number): number[] => { const q = { length: n }; const o = { ...q, 0: 4 }; return Array.from(o, (x: number | undefined, i) => x ?? i) }
export const spreadAtTheCall = (n: number): number[] => { const q = { length: n }; return Array.from({ ...q, 0: 4 }, (x: number | undefined, i) => x ?? i) }
export const otherKeys = (n: number, s: string): number[] => { const o = { length: n, name: s, "01": 5, "-1": 6, "1.5": 7 }; return Array.from(o, (x: number | string | undefined) => x === undefined ? 0 : 1) }
export const oneOfTwo = (b: boolean, n: number): number[] => { const o: { length: number } | { length: number; 0: number } = b ? { length: n } : { length: n, 0: 4 }; return Array.from(o, (x: number | undefined) => x ?? 1) }
// The boundary is assumed, and the report says so.
//@ exact o
export function assumed(o: Len): number { return Array.from(o, () => 0).length }
export const atTheCall = (n: number): number[] => Array.from({ length: n, 1: 8 }, (x: number | undefined) => x ?? -1)
export const iterables = (xs: readonly number[], s: ReadonlySet<number>, m: ReadonlyMap<string, number>, t: string, p: readonly [number, number]): number =>
  Array.from(xs, (x) => x).length + Array.from(s, (x) => x).length + Array.from(m, ([, v]) => v).length + Array.from(t, (c) => c.length).length + Array.from(p, (x) => x).length

// --- refused: an index that the type does not declare may be there ----------------------------------------------------------
export const viaParameter = (o: Len): number => Array.from(o, () => 0).length
export const viaField = (n: number): number[] => { const o = { a: { length: n } }; return Array.from(o.a, (_, i) => i) }
export const hidden = (n: number): number[] => { const a = { length: n, 0: 8 }; const o: Len = a; return Array.from(o, (x: number | undefined) => x === undefined ? 1 : 2) }
export const hiddenAtTheCall = (n: number): number[] => { const a = { length: n, 0: 8 }; return Array.from<number | undefined, number>(a as Len, (x) => x === undefined ? 1 : 2) }
export const cast = (n: number): number[] => { const o = { length: n, 0: 8 } as Len; return Array.from(o, (x: number | undefined) => x === undefined ? 1 : 2) }
const isTwo = (v: Len): v is Two => v.length > 0
export const claimed = (n: number): number[] => { const a = { length: n, 0: 8 }; const o: Len = a; return isTwo(o) ? Array.from(o, (x) => x === undefined ? 1 : 2) : [] }
export const sometimes = (b: boolean, n: number, p: Len): number[] => { const o = b ? { length: n } : p; return Array.from(o, () => 0) }
export const reassigned = (n: number, p: Len): number[] => { let o: Len = { length: n }; if (n > 2) o = p; return Array.from(o, () => 0) }
export const inFunction = (n: number): number[] => { const f = (o: Len): number[] => Array.from(o, () => 0); return f({ length: n }) }
export const ofList = (xs: number[]): number[] => { const o: Len = xs; return Array.from(o, () => 0) }
const passedOn = (o: Len): Len => o
export const viaPassedOn = (n: number): number[] => Array.from(passedOn({ length: n, 0: 3 } as Len), () => 0)
// The element is another object, and it may hold a key that the type of the result reads.
export const unseenKey = (x: Few): (More | undefined)[] => { const o: { length: number; 0?: Few | undefined } = { length: 1, 0: x }; return Array.from<More | undefined>(o) }

// --- refused: an index that is there later, one that is computed, one of a prototype -----------------------------------------
export const later = (n: number): number[] => { const o: Two = { length: n }; o[0] = 5; return Array.from(o, (x) => x ?? 1) }
export const laterByOther = (n: number): number[] => { const o = { length: n }; const p: Two = o; p[0] = 5; return Array.from(o, (x: number | undefined) => x ?? 1) }
export const laterByAssign = (n: number): number[] => { const o = { length: n }; Object.assign(o, { 0: 5 }); return Array.from(o, (x: number | undefined) => x ?? 1) }
export const laterLength = (n: number): number[] => { const o = { length: 1 }; o.length = n; return Array.from(o, (_, i) => i) }
export const whileRead = (n: number): number[] => { const o: Two = { length: n }; return Array.from(o, (x, i) => { if (i === 0) o[1] = 9; return x ?? 0 }) }
export const lengthGetter = (n: number): number[] => { const o = { get length() { return n } }; return Array.from(o, () => 0) }
export const indexGetter = (n: number): number[] => { const o = { length: n, get 0() { return 9 } }; return Array.from(o, (x: number | undefined) => x ?? 1) }
export const prototype = (n: number): number[] => { const o = { __proto__: { 0: 5 }, length: n }; return Array.from(o, (x: number | undefined) => x ?? 1) }

// --- a union of a text and such an object: the object in it must be exact too ------------------------------------------------
type Keyed = { readonly length: number; readonly v: number; readonly 0?: string | undefined }
type TextOr = string | Keyed
type TextOrOne = string | { readonly length: number; readonly 0: number }
const textOr = (n: number): TextOr => { if (n === 2) return "ab"; const k: Keyed = { length: n, v: 1, 0: "x" }; return k }
export const unionExact = (n: number): string => Array.from<string | undefined>(textOr(n))[1] ?? "none"
export const unionNarrowed = (n: number): string => { const o: TextOr = { length: n, v: 1, 0: "x" }; return Array.from<string | undefined>(o)[1] ?? "none" }
const hiddenIn = (n: number): TextOr => { const a = { length: n, v: 1, 0: "x", 1: "y" }; const k: Keyed = a; return k }
export const unionHidden = (n: number): string => Array.from<string | undefined>(hiddenIn(n))[1] ?? "none"
export const unionParameter = (o: TextOr): string => Array.from<string | undefined>(o)[1] ?? "none"
export const unionParameterWith = (o: TextOr): number => Array.from<string | undefined, number>(o, () => 0).length
export const unionRequired = (o: TextOrOne): string | number => Array.from<string | number | undefined>(o)[1] ?? "none"
export const unionRequiredWith = (o: TextOrOne): number => Array.from<string | number | undefined, number>(o, () => 0).length
export const unionOfLists = (o: string | readonly string[]): number => Array.from(o).length
