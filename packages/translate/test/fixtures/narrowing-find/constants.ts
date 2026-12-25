/** T-P6-161: module constants that hold a kept element. The reference run (`model-run.ts`) refuses one whose claim is false,
 * so the module that holds it still elaborates. */
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
type PQ = { readonly _tag: "P"; readonly p: string } | { readonly _tag: "Q"; readonly q: number }
type T = { readonly _tag: "P"; readonly p: string } | { readonly _tag: "Q"; readonly q: number } | { readonly _tag: "R" }
const xs: readonly S[] = [{ _tag: "B", b: 1 }, { _tag: "A", a: "x" }]
const ts: readonly T[] = [{ _tag: "R" }, { _tag: "Q", q: 1 }]
const us: readonly (S | undefined)[] = [undefined, { _tag: "B", b: 1 }]
const ks: readonly (string | number | boolean)[] = [1, true, "ab"]
/** Claims to a literal, whose Lean type is that of its kind, and to a union of strings. */
type E = "e1" | "e2"
const ms: readonly (string | number | boolean)[] = [1, "e1", true]
const os: readonly (string | number | undefined)[] = [1, "e1", undefined]
const bs: readonly (string | bigint)[] = ["a"]
const ds: readonly (string | Date)[] = ["a"]
const ls: readonly ("a" | "b")[] = ["b", "a"]
const ns: readonly (number | null | undefined)[] = [undefined, null, 5]
const as: readonly (string | readonly string[])[] = ["a", ["b"]]
const rs: readonly (string | { readonly x: number })[] = ["a", { x: 4 }]
const es: readonly ("a" | "b" | undefined)[] = ["a", undefined]
const ss: readonly (ReadonlySet<string> | undefined)[] = [undefined, new Set(["a"])]
interface Held { readonly xs: readonly S[] }
function dataOf(o: Held | undefined): string | undefined { return o?.xs.find((x) => x._tag === "A")?.a }
function tagOf(o: Held | undefined): string | undefined { return o?.xs.find((x): x is A => x !== undefined)?._tag }
function listOf(o: Held | undefined): readonly A[] | undefined { return o?.xs.filter((x): x is A => x !== undefined) }

export const found = xs.find((x) => x._tag === "A")?.a
export const foundOf = dataOf({ xs })
export const foundOfNone = dataOf(undefined)
export const missed = xs.find((x): x is A => x._tag === "A" && x.a === "")?._tag
export const keptData = xs.filter((x) => x._tag === "A").map((x) => x.a)
export const text = ks.find((x) => typeof x === "string")
export const number = ks.find((x) => typeof x === "number")
export const boolean = ks.find((x) => typeof x === "boolean")
export const kinds = ks.find((x) => typeof x !== "number")
export const absent = us.find((x): x is undefined => x === undefined)
export const present = us.find((x) => x !== undefined)?._tag
export const notUndefined = ns.filter((x): x is number | null => x !== undefined)
export const notNull = ns.filter((x): x is number | undefined => x !== null)
export const nulls = ns.filter((x): x is null => x === null).length
export const list = as.find((x) => typeof x !== "string")
export const point = rs.find((x) => typeof x !== "string")?.x
export const letters = es.filter((x) => x !== undefined)
export const sets = ss.filter((x) => x !== undefined).length
/** One Lean type on both sides: the false claim changes nothing. */
export const literal = ls.find((x): x is "a" => x === "b")
export const literalText = ms.find((x): x is "e1" => x === "e1")
export const literalNumber = ms.find((x): x is 1 => x === 1)
export const literalBoolean = ms.find((x): x is true => x === true)
export const literalEnum = ms.find((x): x is E => x === "e1")
export const literalMixed = ms.find((x): x is "e1" | 1 => x === "e1")
export const literalKept = ms.filter((x): x is "e1" => x === "e1").length
export const enumKept = ms.filter((x): x is E => x === "e1").length
export const literalOption = os.filter((x): x is "e1" | undefined => x !== 1).length
/** Lists close to the depth budget of the run: the narrowing adds steps to what Lean evaluates. */
const deep: readonly (string | number)[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, "z"]
const wide: readonly (string | number)[] = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n"]
export const deepest = deep.find((x) => typeof x === "string")
export const widest = wide.filter((x) => typeof x === "string")
export const plain = xs.find((x) => x._tag === "B")?._tag

export const claimed = xs.find((x): x is A => x !== undefined)?._tag
export const claimedAt = xs.find((x, i): x is A => i === 0)?._tag
export const claimedOf = tagOf({ xs })
export const claimedList = xs.filter((x): x is A => x !== undefined).length
/** True of the first element kept, false of the second. */
export const claimedLater = ms.filter((x): x is string => x !== 1).length
export const claimedSome = ts.find((x): x is PQ => x !== undefined)?._tag
export const claimedPresent = us.filter((x): x is S => x === undefined).length
export const claimedText = ks.find((x): x is string => x === 1)
export const claimedNumber = ks.find((x): x is number => x === true)
export const claimedBoolean = ks.find((x): x is boolean => x === "ab")
export const claimedKinds = ks.find((x): x is string | boolean => x === 1)
export const claimedAbsent = us.find((x): x is undefined => x !== undefined)
export const claimedListOf = listOf({ xs })
export const claimedNotUndefined = ns.filter((x): x is number | null => x === undefined)
export const claimedNotNull = ns.filter((x): x is number | undefined => x === null)
export const claimedNull = ns.filter((x): x is null => x !== null).length
export const claimedArray = as.find((x): x is readonly string[] => typeof x === "string")
export const claimedRecord = rs.find((x): x is { readonly x: number } => typeof x === "string")?.x
export const claimedLetters = es.filter((x): x is "a" | "b" => x !== "a")
export const claimedSets = ss.filter((x): x is ReadonlySet<string> => x === undefined).length
export const claimedLiteralText = ms.find((x): x is "e1" => x === 1)
export const claimedLiteralNumber = ms.find((x): x is 1 => x === "e1")
export const claimedLiteralBoolean = ms.find((x): x is true => x === "e1")
export const claimedEnum = ms.find((x): x is E => x === 1)
export const claimedLiteralMixed = ms.find((x): x is "e1" | 1 => x === true)
export const claimedLiteralKept = ms.filter((x): x is "e1" => x === 1).length
export const claimedEnumKept = ms.filter((x): x is E => x === 1).length
export const claimedLiteralPresent = os.filter((x): x is "e1" => x === 1).length
export const claimedLiteralOption = os.filter((x): x is "e1" | undefined => x === 1).length
export const claimedBig = bs.find((x): x is bigint => x === "a")
export const claimedBigKept = bs.filter((x): x is bigint => x === "a").length
export const claimedDate = ds.find((x): x is Date => typeof x === "string")
export const claimedDateKept = ds.filter((x): x is Date => typeof x === "string").length
