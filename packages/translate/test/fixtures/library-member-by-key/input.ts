// T-P6-235: a member of a value of the library read by a string key. `<form>Dot` (or `<form>At`, for an element) is the read
// each other `<form>…` spells with a key.
const LENGTH = "length"
const SIZE = "size"
const FIRST = "0"
const KEYS = { count: "length" } as const

/** A union of a string and a list of strings. */
type Text = string | readonly string[]

// --- a list ---
export function listDot(x: readonly number[]): number { return x.length }
export function listKey(x: readonly number[]): number { return x["length"] }
export function listConst(x: readonly number[]): number { return x[LENGTH] }
export function listLocal(x: readonly number[]): number { return x[KEYS.count] }
export function listTemplate(x: readonly number[]): number { return x[`length`] }
export function listParens(x: readonly number[]): number { return (x)[("length")] }

export function presentDot(x: readonly number[]): number { return x?.length }
export function presentKey(x: readonly number[]): number { return x?.["length"] }

export function listChainDot(x: readonly number[] | undefined): number | undefined { return x?.length }
export function listChainKey(x: readonly number[] | undefined): number | undefined { return x?.["length"] }
export function listChainConst(x: readonly number[] | undefined): number | undefined { return x?.[LENGTH] }

// --- a tuple ---
export function tupleDot(x: readonly [number, string]): number { return x.length }
export function tupleKey(x: readonly [number, string]): number { return x["length"] }
export function tupleConst(x: readonly [number, string]): number { return x[LENGTH] }

export function tupleChainDot(x: readonly [number, string] | undefined): number | undefined { return x?.length }
export function tupleChainKey(x: readonly [number, string] | undefined): number | undefined { return x?.["length"] }

// --- a string ---
export function textDot(x: string): number { return x.length }
export function textKey(x: string): number { return x["length"] }
export function textConst(x: string): number { return x[LENGTH] }

export function textChainDot(x: string | null): number | undefined { return x?.length }
export function textChainKey(x: string | null): number | undefined { return x?.["length"] }
export function textChainConst(x: string | null): number | undefined { return x?.[LENGTH] }

export function unitDot(x: "km" | "h"): number { return x.length }
export function unitKey(x: "km" | "h"): number { return x["length"] }

export function eitherDot(x: Text): number { return x.length }
export function eitherKey(x: Text): number { return x["length"] }
export function eitherConst(x: Text): number { return x[LENGTH] }

// --- a `Set` and a `Map` ---
export function setDot(x: ReadonlySet<string>): number { return x.size }
export function setKey(x: ReadonlySet<string>): number { return x["size"] }
export function setConst(x: ReadonlySet<string>): number { return x[SIZE] }

export function setChainDot(x: ReadonlySet<string> | undefined): number | undefined { return x?.size }
export function setChainKey(x: ReadonlySet<string> | undefined): number | undefined { return x?.["size"] }
export function setChainConst(x: ReadonlySet<string> | undefined): number | undefined { return x?.[SIZE] }

export function mapDot(x: ReadonlyMap<string, number>): number { return x.size }
export function mapKey(x: ReadonlyMap<string, number>): number { return x["size"] }
export function mapConst(x: ReadonlyMap<string, number>): number { return x[SIZE] }

// --- an element, at the text of its index ---
export function elementAt(x: readonly number[]): number | undefined { return x[0] }
export function elementKey(x: readonly number[]): number | undefined { return x["0"] }
export function elementConst(x: readonly number[]): number | undefined { return x[FIRST] }

export function beforeAt(x: readonly number[]): number | undefined { return x[-1] }
export function beforeKey(x: readonly number[]): number | undefined { return x["-1"] }

export function halfAt(x: readonly number[]): number | undefined { return x[0.5] }
export function halfKey(x: readonly number[]): number | undefined { return x["0.5"] }

export function unknownAt(x: readonly unknown[]): unknown { return x[0] }
export function unknownKey(x: readonly unknown[]): unknown { return x["0"] }

export function memberAt(x: readonly [number, string]): string { return x[1] }
export function memberKey(x: readonly [number, string]): string { return x["1"] }

export function carriedAt(x: readonly [number, unknown]): string { return typeof x[1] === "string" ? x[1] : "other" }
export function carriedKey(x: readonly [number, unknown]): string { return typeof x["1"] === "string" ? x["1"] : "other" }

export function innerAt(x: readonly [number, unknown]): number { return Array.isArray(x[1]) ? x[1].length : -1 }
export function innerKey(x: readonly [number, unknown]): number { return Array.isArray(x["1"]) ? x["1"].length : -1 }

export function absentAt(x: readonly [number, unknown]): boolean { return Array.isArray(x[1]) && x[1].some((v) => v === null) }
export function absentKey(x: readonly [number, unknown]): boolean { return Array.isArray(x["1"]) && x["1"].some((v) => v === null) }

export function deepAt(x: readonly [number, unknown]): unknown { return Array.isArray(x[1]) ? x[1][0] : "other" }
export function deepKey(x: readonly [number, unknown]): unknown { return Array.isArray(x["1"]) ? x["1"]["0"] : "other" }

export function unitOfAt(x: string): string | undefined { return x[0] }
export function unitOfKey(x: string): string | undefined { return x["0"] }

export function eitherOfAt(x: Text): string | undefined { return x[0] }
export function eitherOfKey(x: Text): string | undefined { return x["0"] }

// --- the read inside a larger expression ---
export function insideDot(x: readonly string[]): number { let n = 0; for (let i = 0; i < x.length; i++) n += x[i]?.length ?? 0; return n }
export function insideKey(x: readonly string[]): number { let n = 0; for (let i = 0; i < x["length"]; i++) n += x[i]?.["length"] ?? 0; return n }

export function narrowedDot(x: unknown): number { return Array.isArray(x) ? x.length : typeof x === "string" ? x.length : -1 }
export function narrowedKey(x: unknown): number { return Array.isArray(x) ? x["length"] : typeof x === "string" ? x["length"] : -1 }

// --- a constant of the library ---
export function globalDot(x: number): boolean { return x < Number.MAX_SAFE_INTEGER }
export function globalKey(x: number): boolean { return x < Number["MAX_SAFE_INTEGER"] }

export const OF_LIST = [1, 2, 3]["length"]
export const OF_SET = new Set(["a", "b", "a"])["size"]
