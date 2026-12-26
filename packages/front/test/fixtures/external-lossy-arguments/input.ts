// T-P6-293: operands of an external whose encoding drops something the member may read. Hand-written.
interface P { readonly a: number; readonly b: number }
interface Q { readonly a: number }
type U = { k: "x"; v: number } | { k: "y"; v: number }
type V = { ok: true; v: number } | { ok: false; e: string }
type Only = { k: "x" } | { k: "y" }

// --- refused: nothing in the model has the detail ----------------------------------------------------------------------
export const zeroSign = (): boolean => { const a = 0; const b = -0; return a.toLocaleString() === b.toLocaleString() }
export const zeroSignOfArgument = (): number => { const y = -0; return Math.atan2(y, -4) }
export const keyOrder = (): boolean => { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return JSON.stringify(p) === JSON.stringify(q) }
export const keyOrderIndented = (): boolean => { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export const keyList = (): boolean => { const p: P = { a: 1, b: 2 }; const q: P = { b: 2, a: 1 }; return Object.keys(p).join() === Object.keys(q).join() }
export const heldKeyOrder = (n: number): string => { const o = { p: { a: n, b: n } }; return JSON.stringify(o, null, 2) }
export const absentKey = (c: boolean): boolean => { const o: { a?: number | undefined } = c ? {} : { a: undefined }; return Object.hasOwn(o, "a") }
export const ownUndefined = (): boolean => { const o: { readonly a?: number | undefined } = { a: undefined }; const p: { readonly a?: number | undefined } = {}; return Object.hasOwn(o, "a") === Object.hasOwn(p, "a") }
export const overwrites = (c: boolean): { b: number; a?: number | undefined } => { const o: { a?: number | undefined } = c ? {} : { a: undefined }; return Object.assign({ b: 1 }, o) }
const inc1 = (x: number): number => x + 1
const inc2 = (y: number): number => y + 1
export const functionText = (): boolean => inc1.toString() === inc2.toString()
export const heldFunction = (n: number): string => [() => n].join()
export const frozen = (): boolean => { const b: Q = Object.freeze({ a: 1 }); const d: Q = { ...b }; return Object.isFrozen(b) === Object.isFrozen(d) }
export const frozenList = (xs: readonly number[]): boolean => Object.isFrozen(xs)
// The tag of a variant is a key its record leaves out: its order against the others, and which tag it is.
export const tagOrder = (): boolean => { const p: U = { k: "x", v: 1 }; const q: U = { v: 1, k: "x" }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export const tagValue = (): boolean => { const p: U = { k: "x", v: 1 }; const q: U = { k: "y", v: 1 }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export const booleanTag = (): boolean => { const p: V = { ok: true, v: 1 }; const q: V = { v: 1, ok: true }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export const heldTag = (): string => { const p = { u: { k: "x", v: 1 } } satisfies { u: U }; return JSON.stringify(p, null, 2) }
export const tagKeys = (): boolean => { const p: U = { k: "x", v: 1 }; const q: U = { v: 1, k: "x" }; return Object.keys(p).join() === Object.keys(q).join() }
export const tuple = (p: readonly [number, number]): number => p.findLastIndex((x) => x > 1)
// The replacer is called again on each value its answer holds, and on those only the run knows.
export const replacer = (k: number): string => JSON.stringify(k, () => [k])
export const replacerOfList = (n: number): string => JSON.stringify([n], () => [1])
// Only the keys of an object written at the call are known, and `Array.from` reads each index below the `length`.
export const viaName = (n: number): number[] => { const o = { length: n }; return Array.from(o, () => 0) }
export const viaParameter = (o: { readonly length: number }): number => Array.from(o, () => 0).length

// --- accepted: the member does not read it, the program fixes it, or the run sees it -------------------------------------
export const texts = (a: string, b: boolean): string => [a.padStart(3), [b].join()].join("-")
export const fraction = (): string => (0.25).toFixed(2)
export const fractions = (x: number): string => [x, 0.25].join()
export const writtenZeros = (): number => Math.atan2(0, -4) - Math.atan2(-0, -4)
export const writtenKeys = (n: number): string => JSON.stringify({ b: n, a: n }, null, 2)
export const oneKey = (n: number): string => { const o = { n }; return JSON.stringify(o, null, 2) }
// Which nil an absent value is, its type says.
export const whichNil = (x: string | null): string => { const o = { x }; return JSON.stringify(o, null, 2) }
export const oneKeyList = (n: number): string[] => { const o = { n }; return Object.keys(o) }
export const requiredKey = (n: number, k: string): boolean => { const o = { b: n, a: n }; return Object.hasOwn(o, k) }
export const assigned = (a: number): Q => Object.assign({ a }, { a: 2 })
// What the operands decide a callback gets: `undefined` and each index, the match with its place and its text, the one value.
export const countedFrom = (n: number): number[] => Array.from({ length: n }, () => 0)
export const indexesFrom = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
export const absentFrom = (n: number): boolean[] => Array.from({ length: n }, (x: number | undefined) => x === undefined)
export const defaultFrom = (n: number): number[] => Array.from({ length: n }, (x: number = 5) => x)
export const voidFrom = (n: number): boolean[] => Array.from({ length: n }, (x: void) => x === undefined)
export const replacedAt = (s: string): string => s.replace("a", (m, at: number, all: string) => m + String(at) + all)
export const replacedAllAt = (s: string, t: string): string => s.replaceAll(t, (m, at: number, all: string) => m + String(at) + all)
export const replacerOfNumber = (n: number): string => JSON.stringify(n, (k: string, v: number) => v + 1)
export const replacerConstant = (n: number): string => JSON.stringify(n, () => 1)
export const absentReplacer = (n: number, f?: (k: string, v: number) => number): string => JSON.stringify(n, f)
// A rest parameter takes what the member passes; a parameter past it gets `undefined`.
export const restFrom = (xs: readonly number[]): number[] => Array.from(xs, (...p: number[]) => p.length)
export const restUnread = (xs: readonly number[]): number[] => Array.from(xs, (...p: number[]) => 1)
export const restReplacer = (s: string): string => s.replace("a", (...p: (string | number)[]) => String(p.length))
export const restComparator = (xs: readonly number[]): number[] => xs.toSorted((...p: number[]) => (p[0] ?? 0) - (p[1] ?? 0))
export const paddedReplacer = (s: string): string => s.replace("a", (m: string, at: number, all: string, more?: number) => (more === undefined ? m : ""))
export const eachOfPair = (p: readonly [string, number]): string[] => Array.from(p, (x: string | number) => typeof x)
export const movedObjects = (xs: readonly P[]): readonly P[] => xs.toReversed()
export const movedFunctions = (fs: readonly (() => number)[]): readonly (() => number)[] => fs.toReversed()
export const valuesOfMap = (m: ReadonlyMap<string, P>, k: string): boolean => m.has(k)
export const callback = (xs: readonly P[], a: number): number => xs.findLastIndex((x) => x.a === a)
export const pairs = (xs: readonly (readonly [number, number])[]): Record<string, number> => Object.fromEntries(xs)
export const firstIsSeed = (xs: readonly number[]): number => xs.reduceRight((a, b) => a - b)
export const groupedByNumber = (xs: readonly number[]): number => Map.groupBy(xs, (x, i) => i % 2).size
export const groupedByChoice = (xs: readonly number[]): number => Map.groupBy(xs, (x) => (x > 1 ? 1 : 0)).size
export const entriesOfMap = (m: Map<string, { a: number }>): Record<string, { a: number }> => Object.fromEntries(m)
export const writtenTag = (n: number): string => JSON.stringify({ k: "x", v: n } satisfies U, null, 2)
export const writtenTags = (n: number): string => JSON.stringify([{ k: "x", v: n }, { v: n, k: "y" }] satisfies U[], null, 2)
export const writtenOrNull = (n: number): string => JSON.stringify([{ b: n, a: n }, null], null, 2)
export const onlyTag = (): string => { const p: Only = { k: "x" }; return JSON.stringify(p, null, 2) }
export const ownTag = (k: string): boolean => { const p: U = { k: "x", v: 1 }; return Object.hasOwn(p, k) }
export const mergedTag = (): { k: "x" | "y"; v: number; w: number } => { const p: U = { k: "x", v: 1 }; return Object.assign({ w: 1 }, p) }
export const optionalComparator = (xs: readonly number[], by: ((a: number, b: number) => number) | undefined): number[] => [...xs].sort(by)
