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
// What only the type of a moved operand says, read at the type of the result or of the callback: the tag of a variant, the nil of a field.
type X = { k: "x"; v: number }
type Y = { k: "y"; v: number }
type Nil = { a: string | null | undefined }
type Boxed = { w: { u: U } }
const px: X = { k: "x", v: 1 }
const py: Y = { k: "y", v: 1 }
const tag = (u: U): string => u.k
const tags = (xs: readonly U[]): string => xs.map(tag).join()
const listed = (xs: readonly string[]): string => xs.join()
export const movedPair = (): boolean => { const p: readonly [X, Y] = [px, py]; const q: readonly [Y, X] = [py, px]; return tags(Array.from(p)) === tags(Array.from(q)) }
export const movedWrittenPair = (): boolean => tags(Array.from([{ k: "x", v: 1 }, { k: "y", v: 1 }] satisfies [U, U])) === tags(Array.from([{ k: "y", v: 1 }, { k: "x", v: 1 }] satisfies [U, U]))
export const movedOne = (): boolean => tags(Array.of<U>(px)) === tags(Array.of<U>(py))
export const movedList = (): boolean => { const xs: X[] = [px]; const ys: Y[] = [py]; return tags(Array.from<U>(xs)) === tags(Array.from<U>(ys)) }
export const movedValues = (): boolean => tags(Object.values<U>({ a: px })) === tags(Object.values<U>({ a: py }))
const inGroup = (m: ReadonlyMap<string, readonly U[]>): string => tags(m.get("a") ?? [])
export const movedGroup = (): boolean => { const xs: X[] = [px]; const ys: Y[] = [py]; const h = (): string => "a"; return inGroup(Map.groupBy<string, U>(xs, h)) === inGroup(Map.groupBy<string, U>(ys, h)) }
const inRecord = (o: Record<string, U>): string => { const u = o["a"]; return u === undefined ? "" : u.k }
export const movedEntries = (): boolean => { const xs: [string, X][] = [["a", px]]; const ys: [string, Y][] = [["a", py]]; return inRecord(Object.fromEntries<U>(xs)) === inRecord(Object.fromEntries<U>(ys)) }
const inLists = (xs: readonly (readonly U[])[]): string => xs.map(tags).join()
export const movedLists = (): boolean => { const xs: X[][] = [[px]]; const ys: Y[][] = [[py]]; return inLists(Array.from<U[]>(xs)) === inLists(Array.from<U[]>(ys)) }
const inBoxes = (xs: readonly Boxed[]): string => xs.map((b) => b.w.u.k).join()
export const movedDeep = (): boolean => { const xs: { w: { u: X } }[] = [{ w: { u: px } }]; const ys: { w: { u: Y } }[] = [{ w: { u: py } }]; return inBoxes(Array.from<Boxed>(xs)) === inBoxes(Array.from<Boxed>(ys)) }
const nils = (xs: readonly Nil[]): string => xs.map((o) => (o.a === null ? "null" : "undefined")).join()
export const movedNil = (): boolean => { const xs: { a: string | null }[] = [{ a: null }]; const ys: { a: string | undefined }[] = [{ a: undefined }]; return nils(Array.from<Nil>(xs)) === nils(Array.from<Nil>(ys)) }
// One type says of `a` what the encoding has, a union of texts; the other says nothing. What each says of `d` is still told apart.
type Texts = { a: "m" | "n"; b: X; c: Y; d: X }
type Text = { a: string; b: X; c: Y; d: Y }
const last = (xs: readonly { a: string; b: X; c: Y; d: U }[]): string => xs.map((o) => o.d.k).join()
export const movedCounted = (): boolean => { const xs: Texts[] = [{ a: "m", b: px, c: py, d: px }]; const ys: Text[] = [{ a: "m", b: px, c: py, d: py }]; return last(Array.from<{ a: string; b: X; c: Y; d: U }>(xs)) === last(Array.from<{ a: string; b: X; c: Y; d: U }>(ys)) }
type Null = string | null
type Undefined = string | undefined
const which = (xs: readonly (string | null | undefined)[]): string => xs.map((x) => (x === null ? "null" : "undefined")).join()
export const movedAliasedNil = (): boolean => { const xs: Null[] = [null]; const ys: Undefined[] = [undefined]; return which(Array.from<string | null | undefined>(xs)) === which(Array.from<string | null | undefined>(ys)) }
export const movedToCallback = (): boolean => { const p: readonly [X, Y] = [px, py]; const q: readonly [Y, X] = [py, px]; return listed(Array.from(p, tag)) === listed(Array.from(q, tag)) }
export const movedByIndex = (): boolean => listed(Array.from({ length: 1, 0: { k: "x", v: 1 } satisfies U }, tag)) === listed(Array.from({ length: 1, 0: { k: "y", v: 1 } satisfies U }, tag))
/** An element that is a constant of the type of its object (EL-COMP-018), which the Lean record leaves out. */
export const movedLiteral = (): boolean => listed(Array.from({ length: 1, 0: "a" as const })) === listed(Array.from({ length: 1, 0: "b" as const }))
const callX = (fs: readonly ((x: X) => string)[]): string => fs.map((g) => g({ k: "x", v: 1 })).join()
const callY = (fs: readonly ((y: Y) => string)[]): string => fs.map((g) => g({ k: "y", v: 1 })).join()
/** One list of functions, given to two types: here the type of the result says the tag, not that of the operand. */
export const movedFunctions = (fs: readonly ((u: U) => string)[]): boolean => callX(Array.from<(x: X) => string>(fs)) === callY(Array.from<(y: Y) => string>(fs))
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
// Elements that may be `undefined`: such a sort is in no row.
export const sorted = (x: number): (string | undefined)[] => { const l: readonly (string | undefined)[] = ["b", "a"]; return l.toSorted((a) => ((a ?? "").length * 3 * x > 1 ? 1 : a === "a" ? -1 : 1)) }
export const sortedAlways = (x: number): (boolean | undefined)[] => { const l: readonly (boolean | undefined)[] = [true, false]; return l.toSorted(() => x) }
export const sortedMaybe = (x: number, by: boolean): string[] => { const f = by ? (a: string, b: string): number => (a.length * 3 * x > 1 ? 1 : a < b ? -1 : 1) : undefined; return ["b", "a"].toSorted(f) }
// What the operands decide: the indexes of an object read by index, the elements of a tuple, the match of a text with its place, one value.
export const counted = (x: number): number[] => Array.from({ length: x }, (_, i) => i)
export const indexed = (x: number): string[] => Array.from({ length: 2 }, (_, i) => (i * 3 * x > 1 ? "a" : "b"))
export const indexedConstant = (x: number): string[] => Array.from({ length: 2 }, () => (3 * x > 1 ? "a" : "b"))
export const indexedAbsent = (x: number): string[] => Array.from({ length: 2 }, (y: number | undefined) => (y === undefined && 3 * x > 1 ? "a" : "b"))
export const indexedDefault = (x: number): string[] => Array.from({ length: 2 }, (y: number = 3) => (y * x > 1 ? "a" : "b"))
export const indexedValue = (x: number): string[] => Array.from({ length: 2, 1: 3 }, (y: number | undefined) => ((y ?? 1) * x > 1 ? "a" : "b"))
export const indexedWhole = (x: number): string[] => Array.from({ length: 1, 0: 3 }, (y: number) => (y * x > 1 ? "a" : "b"))
export const indexedLiteral = (x: number): string[] => Array.from({ length: 2, 0: "a" as const, 1: "b" as const }, (y, i) => (y === "b" && i * 3 * x > 1 ? "a" : "b"))
export const indexedLiteralBeside = (x: number): string[] => Array.from({ length: 2, 0: "a" as const, 1: "c".trim() }, (y) => (y === "a" && 3 * x > 1 ? "a" : "b"))
export const indexedLiteralUpTo = (x: number): string[] => Array.from({ length: ["c", "d"].length, 0: "a" as const, 1: "b" as const }, (y: string | undefined) => (y === "b" && 3 * x > 1 ? "a" : "b"))
export const indexedFlag = (x: number): string[] => Array.from({ length: 1, 0: false as const }, (y) => (!y && 3 * x > 1 ? "a" : "b"))
export const mappedUnlike = (x: number): string[] => { const p: readonly [string, number] = ["a", 3]; return Array.from(p, (y: string | number) => (typeof y === "number" && y * x > 1 ? "a" : "b")) }
export const mappedMaybe = (x: number, by: boolean): string[] => { const f = by ? (y: string): string => (y.length * 3 * x > 1 ? "a" : "b") : undefined; return f === undefined ? ["c"] : Array.from(["d"], f) }
export const jsonScalar = (x: number): string => JSON.stringify(3, (k: string, v: number) => (k === "" && v * x > 1 ? 1 : 2))
export const jsonConstant = (x: number): string => JSON.stringify("a", () => 3 * x > 1)
export const replacedAt = (x: number, s: string): string => s.replace("c", (m, at: number, all: string) => (at * x > 1 && all.length === 3 ? "b" : "c"))
export const replacedAllAt = (x: number, s: string): string => s.replaceAll("", (m, at: number) => (at * x > 1 ? "b" : "c"))
export const replacedPadded = (x: number, s: string): string => s.replace("a", (m: string, at: number, all: string, more?: number) => ((more ?? 3) * x > 1 ? "b" : "c"))

// A rest parameter takes all the member passes.
export const replacedRest = (x: number, s: string): string => s.replace("a", (...p: (string | number)[]) => (p.length * x > 1 ? "b" : "c"))
export const mappedRest = (x: number): string[] => Array.from([3], (...p: number[]) => (p.length === 2 && (p[0] ?? 0) * x > 1 ? "a" : "b"))
export const mappedRestUnread = (x: number): string[] => Array.from([3], (...p: number[]) => (3 * x > 1 ? "a" : "b"))
export const sortedRest = (x: number): (string | undefined)[] => { const l: readonly (string | undefined)[] = ["b", "a"]; return l.toSorted((...p: (string | undefined)[]) => (p.length * x > 1 ? 1 : -1)) }

/** Two callbacks that differ on a constant of the type of the object are two values. */
const isA = (y: string | undefined): number => (y === "a" ? 1 : 0)
const isTwiceA = (y: string | undefined): number => (y === "a" ? 2 : 0)
export const firstOfLiterals = (n: number): number[] => Array.from({ length: n, 0: "a" as const, 1: "b" as const }, isA)
export const secondOfLiterals = (n: number): number[] => Array.from({ length: n, 0: "a" as const, 1: "b" as const }, isTwiceA)

/** The callback is not called on an empty array, nor a fold without a seed on one element. */
export const neverIndexed = (x: number): number[] => Array.from({ length: 0 }, () => x * 2)
export const neverMatched = (x: number): string => "abc".replace("d", () => x.toFixed(2))
export const neverCalled = (x: number): number => [3].reduce((a, y) => a * x + y)

// --- nothing the member reads is dropped --------------------------------------------------------------------------------
export const texts = (a: string, b: boolean): string => [a.padStart(3), [b].join()].join("-")
export const moved = (x: number): number[] => [x, 1].toReversed()
export const cosine = (x: number): number => { const xs = [x]; return Math.clz32(xs.length) }
