// T-P6-293: calls of an external over an operand whose encoding drops something the member reads. Hand-written.
type U = { k: "x"; v: number } | { k: "y"; v: number }
type Only = { k: "x" } | { k: "y" }

// --- two calls the program makes different: two constants ---------------------------------------------------------------
export const sameFixed = (): boolean => { const a = 0.25; const b = 0.75; return a.toFixed(2) === b.toFixed(2) }
export const sameText = (): boolean => { const a = 0.25; const b = 0.75; return a.toString() === b.toString() }
export const sameJoin = (): boolean => [0.25].join() === [0.75].join()
export const sameJson = (): boolean => JSON.stringify({ a: 0.25 }, null, 2) === JSON.stringify({ a: 0.75 }, null, 2)
export const sameOrder = (): boolean => JSON.stringify({ a: 1, b: 2 }, null, 2) === JSON.stringify({ b: 2, a: 1 }, null, 2)
export const sameNil = (): boolean => {
  const a: string | null = null
  const b: string | undefined = undefined
  return JSON.stringify({ a: a as string | null }, null, 2) === JSON.stringify({ a: b as string | undefined }, null, 2)
}
export const sameAngle = (): boolean => Math.atan2(0, -4) === Math.atan2(-0, -4)
/** The tag of a variant is not in its Lean record. */
export const sameTag = (): boolean => JSON.stringify({ k: "x", v: 1 } satisfies U, null, 2) === JSON.stringify({ k: "y", v: 1 } satisfies U, null, 2)
export const sameTagOrder = (): boolean => JSON.stringify({ k: "x", v: 1 } satisfies U, null, 2) === JSON.stringify({ v: 1, k: "x" } satisfies U, null, 2)
export const sameHeldTag = (): boolean => JSON.stringify([{ k: "x", v: 1 }] satisfies U[], null, 2) === JSON.stringify([{ k: "y", v: 1 }] satisfies U[], null, 2)
export const sameOnlyTag = (): boolean => { const p: Only = { k: "x" }; const q: Only = { k: "y" }; return JSON.stringify(p, null, 2) === JSON.stringify(q, null, 2) }
export const sameOwnTag = (): boolean => { const p: U = { k: "x", v: 1 }; const q = { v: 1 }; return Object.hasOwn(p, "k") === Object.hasOwn(q, "k") }
const tagOf = (o: { k: "x" | "y"; v: number; w: number }): string => o.k
export const sameMergedTag = (): boolean => {
  const p: U = { k: "x", v: 1 }
  const q: U = { k: "y", v: 1 }
  return tagOf(Object.assign({ w: 1 }, p)) === tagOf(Object.assign({ w: 1 }, q))
}
/** Equal calls are still one constant. */
export const equalFixed = (): boolean => { const a = 0.25; const b = 0.25; return a.toFixed(2) === b.toFixed(2) }

// --- a value only the run has: the call leaves the model where the encoding dropped something ----------------------------
export const fixed = (x: number): string => x.toFixed(2)
export const chained = (x: number | undefined): string | undefined => x?.toFixed(2)
export const list = (x: number): string => { const xs = [x, 1]; return xs.join() }
export const written = (x: number): string => [0.5, x, 1].join()
export const tuples = (x: number): string => { const xs: (readonly [string, number, number])[] = [["a", x, 1]]; return xs.join() }
export const lastOfTuple = (x: number): string => { const xs: (readonly [string, number])[] = [["a", x]]; return xs.join() }
export const nullables = (x: number): string => { const xs: (number | null)[] = [x, null]; return xs.join() }
export const nilables = (x: number): string => { const xs: (number | null | undefined)[] = [null, x, undefined]; return xs.join() }
export const unions = (x: number): string => { const xs: (string | number)[] = ["a", x]; return xs.join() }
export const record = (x: number): string => { const o = { x }; return JSON.stringify(o, null, 2) }
export const writtenRecord = (x: number): string => JSON.stringify({ b: "b", x, a: [x] }, null, 2)
export const variants = (x: number): string => JSON.stringify([{ k: "x", v: 1 }, { k: "y", v: x }] satisfies U[], null, 2)
export const recordOrNull = (x: number): string => JSON.stringify([{ b: 1, a: x }, null], null, 2)
export const lookup = (x: number): boolean => new Map<number, { a: number }>([[1, { a: 1 }]]).has(x)
export const fromMap = (x: number): Record<string, number> => Object.fromEntries(new Map([["a", x]]))
export const fromWritten = (x: number): Record<string, number> => Object.fromEntries([[1, x]])
export const fromKeys = (m: ReadonlyMap<number, number>): Record<string, number> => Object.fromEntries(m)
export const subset = (x: number, ys: Set<number>): boolean => new Set([x]).isSubsetOf(ys)
export const hasKey = (x: number): boolean => { const m = new Map<number, { a: number }>([[1, { a: 1 }]]); m.set(x, { a: 1 }); return m.has(0.25) }
export const fromPairs = (x: number): Record<string, number> => { const xs: [number, number][] = [[x, 1]]; return Object.fromEntries(xs) }
export const locale = (x: number): string => x.toLocaleString()
export const localeOfList = (x: number): string => { const xs = [x]; return xs.toLocaleString() }
export const angle = (x: number): number => Math.atan2(x, -4)

// --- a callback: one that leaves the model is not told apart from another that does ---------------------------------------
export const found = (x: number): number => [3].findLastIndex((y) => y * x > 1)
export const foundAt = (x: number): number => [3, 3, 3].findLastIndex((y, i) => i * x > 1)
export const foundIn = (x: number): number => [3].findLastIndex((y, i, ys) => ys.length * x * 3 > 1)
export const foundConstant = (x: number): number => [3].findLastIndex(() => 3 * x > 1)
export const mapped = (x: number): string[] => Array.from([3], (y) => (y * x > 1 ? "a" : "b"))
export const mappedWide = (x: number): string[] => Array.from([3], (y: string | number, i: number | undefined) => (typeof y === "number" && i !== undefined && y * x > 1 ? "a" : "b"))
export const mappedText = (x: number): string[] => Array.from("abc", (c) => (c.length * 3 * x > 1 ? "a" : "b"))
export const mappedSet = (x: number): string[] => Array.from(new Set([3]), (y) => (y * x > 1 ? "a" : "b"))
export const mappedMap = (x: number): string[] => Array.from(new Map([["k", 3]]), (e) => (e[1] * x > 1 ? "a" : "b"))
export const grouped = (x: number): number => Map.groupBy([3, 1], (y) => (y * x > 1 ? "a" : "b")).size
export const groupedKey = (x: number): Map<number, number[]> => Map.groupBy([3], () => x)
export const replaced = (x: number, s: string): string => s.replace("a", (m) => (m.length * 3 * x > 1 ? "b" : "c"))
export const replacedAll = (x: number, s: string): string => s.replaceAll("a", () => (3 * x > 1 ? "b" : "c"))
export const folded = (x: number): string => [3].reduceRight((a, y) => (y * x > 1 ? "a" : a), "b")
export const reduced = (x: number): number => [3, 1].reduce((a, y) => (a * x > 1 ? 1 : 0))
export const reducedRight = (x: number): number => [1, 3].reduceRight((a, y) => (a * x > 1 ? 1 : 0))
export const mappedPair = (x: number): string[] => { const p: readonly [number, number] = [3, 3]; return Array.from(p, (y) => (y * x > 1 ? "a" : "b")) }
export const sorted = (x: number): string[] => ["b", "a"].toSorted((a) => (a.length * 3 * x > 1 ? 1 : a === "a" ? -1 : 1))
export const sortedAlways = (x: number): boolean[] => [true, false].toSorted(() => x)
export const sortedMaybe = (x: number, by: boolean): string[] => { const f = by ? (a: string, b: string): number => (a.length * 3 * x > 1 ? 1 : a < b ? -1 : 1) : undefined; return ["b", "a"].toSorted(f) }
/** The callback is not called on an empty array, nor a fold without a seed on one element. */
export const neverCalled = (x: number): number => [3].reduce((a, y) => a * x + y)

// --- nothing the member reads is dropped --------------------------------------------------------------------------------
export const texts = (a: string, b: boolean): string => [a.padStart(3), [b].join()].join("-")
export const moved = (x: number): number[] => [x, 1].toReversed()
export const cosine = (x: number): number => { const xs = [x]; return Math.clz32(xs.length) }
