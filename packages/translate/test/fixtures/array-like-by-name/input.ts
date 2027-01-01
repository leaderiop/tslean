// T-P6-355: what `Array.from` gives of an object that has a name, and reads by index below its `length`.
type Two = { length: number; 0?: number | undefined; 1?: number | undefined }

export const viaName = (n: number): number[] => { const o = { length: n }; return Array.from(o, () => 7) }
export const viaPlaces = (n: number): number[] => { const o = { length: n }; return Array.from(o, (_, i) => i) }
export const viaIndex = (n: number): number[] => { const o = { length: n, 1: 8 }; return Array.from(o, (x: number | undefined) => x ?? -1) }
export const viaBoth = (n: number): number[] => { const o = { length: n, 2: 9, 0: 7 }; return Array.from(o, (x: number | undefined, i) => (x ?? 1) * 10 + i) }
export const viaOptional = (n: number): number[] => { const o: Two = { length: n, 1: 5 }; return Array.from(o, (x) => x ?? -1) }
export const withUndefined = (n: number): number[] => { const o: Two = { length: n, 0: undefined, 1: 5 }; return Array.from(o, (x) => x ?? -1) }
export const withoutFunction = (n: number): (number | undefined)[] => { const o: Two = { length: n, 0: 4 }; return Array.from(o) }
const THREE = { length: 3 }
export const viaConstant = (n: number): number[] => Array.from(THREE, (_, i) => i + n)
const made = (n: number): { readonly length: number } => ({ length: n })
export const viaResult = (n: number): number[] => Array.from(made(n), (_, i) => i)
export const viaSecondName = (n: number): number[] => { const o = { length: n, 0: 3 }; const p = o; return Array.from(p, (x: number | undefined) => x ?? 2) }
export const viaChoice = (n: number): number[] => { const o = n > 1 ? { length: n, 0: 3 } : { length: 2, 0: 4 }; return Array.from(o, (x: number | undefined) => x ?? 2) }
export const viaSpread = (n: number): number[] => { const q = { length: n, 0: 1 }; const o = { ...q, 0: 4 }; return Array.from(o, (x: number | undefined, i) => x ?? i) }
export const spreadAtTheCall = (n: number): number[] => { const q = { length: n }; return Array.from({ ...q, 0: 4 }, (x: number | undefined, i) => x ?? i) }
export const otherKeys = (n: number): number[] => { const o = { "01": 5, length: n, "-1": 6, "1.5": 7, name: 3 }; return Array.from(o, (x: number | undefined) => x ?? 0) }
export const oneOfTwo = (n: number): number[] => { const o: { length: number } | { length: number; 0: number } = n > 1 ? { length: n } : { length: n, 0: 4 }; return Array.from(o, (x: number | undefined) => x ?? 1) }
export const text = (n: number): string[] => { const o = { length: n, 1: "b".trim() }; return Array.from(o, (x: string | undefined) => x ?? "none") }
export const atTheCall = (n: number): number[] => Array.from({ length: n, 1: 8 }, (x: number | undefined) => x ?? -1)
// An element is moved, not read: one that is a fraction ends no run.
export const movedFraction = (n: number): number[] => { const o = { length: 2, 1: n }; return Array.from(o, (x: number | undefined) => x ?? -1) }
// The length is another one than that which was written first.
export const counted = (n: number): number[] => { const o = { length: n + 1 }; return Array.from(o, (_, i) => i) }
// A union of a text and such an object: the object in it is made here, with the keys of its type.
type Keyed = { readonly length: number; readonly v: number; readonly 0?: string | undefined }
const textOr = (n: number): string | Keyed => { if (n === 2) return "ab"; const k: Keyed = { length: n, v: 1, 0: "x" }; return k }
export const ofUnion = (n: number): (string | undefined)[] => Array.from<string | undefined>(textOr(n))
