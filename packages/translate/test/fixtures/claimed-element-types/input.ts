/** T-P6-301: a test of the elements of a list that `Array.from` makes. The declared type decides the test only where it is a fact. */
interface Stored { readonly v: number | undefined }
interface Added { readonly v: number | undefined; readonly z: number }

// A claim: the elements are `undefined`, and each function answers `false` in Node.
export function claimed(): boolean { return Array.from<number>({ length: 1 }).every((x) => typeof x === "number") }
export function claimedContext(): boolean { const xs: number[] = Array.from({ length: 1 }); return xs.every((x) => typeof x === "number") }
export function claimedMapped(): boolean { return Array.from({ length: 1 }, (x: number) => typeof x === "number").every((b) => b) }

export function claimedDepth(d?: 2): boolean { return [[[1]]].flat(d).every((x) => typeof x === "number") }
export function claimedDepthLeftOut(): boolean { return [[[1]]].flat<number[][][], 2>().every((x) => typeof x === "number") }
export function claimedPosition(x: "a" | "b" = "a"): boolean { return "a".replace(x, (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }

// A fact: the elements are those of a list.
export function given(xs: readonly number[]): boolean { return Array.from(xs).every((x) => typeof x === "number") }
// The true type: an element may be `undefined`, so the test is made.
export function maybe(): boolean { return Array.from<number | undefined>({ length: 1 }).every((x) => typeof x === "number") }

// The forms that build a list from a length, each accepted.
export function filled(n: number): readonly number[] { return Array.from({ length: n }, () => 0) }
export function counted(n: number): readonly number[] { return Array.from<number, number>({ length: n }, (_, i) => i) }
export function absent(n: number): readonly boolean[] { return Array.from({ length: n }, (x: number | undefined) => typeof x === "number") }
export function defaulted(n: number): readonly number[] { return Array.from({ length: n }, (x: number = 5) => x) }
export function allGiven(): readonly string[] { return Array.from({ length: 2, 0: "a", 1: "b" }) }
// Refused: the list may hold an object with the key that the predicate adds (T-P6-293).
export function lastAdded(xs: readonly Stored[]): number { return xs.findLast((x): x is Added => true)?.v ?? 1 }
export function replaced(s: string): string { return s.replace("a", (m: string, at: number, all: string) => m + all) }
// Refused: the type of the parameter says the depth, and nothing checks it (T-P6-407).
export function flattened(xs: readonly (readonly number[])[], d?: 1): readonly number[] { return xs.flat(d) }
const ONE = 1
export function flattenedNamed(xs: readonly (readonly number[])[]): readonly number[] { return xs.flat(ONE) }
export function flattenedOnce(xs: number[][]): readonly number[] { return xs.flat<number[][], 1>() }
export function replacedEither(s: string, x: "a" | "b"): string { return s.replace(x, (m: string, at: number) => m + String(at)) }
