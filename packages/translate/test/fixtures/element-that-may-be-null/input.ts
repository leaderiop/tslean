/** T-P6-792: a read of an element that may be `null`. A stored `null` stays `null`, and an element that is not there is `undefined`. */

type MaybeNull = number | null
type Nils = number | null | undefined
interface Rec { readonly a: number }

/** Which value it is: -1 `null`, -2 `undefined`, 1000 and more a value. */
const ofNumber = (value: number | null | undefined): number => (value === null ? -1 : value === undefined ? -2 : 1000 + value)
const ofText = (value: string | null | undefined): number => (value === null ? -1 : value === undefined ? -2 : 1000 + value.length)
const ofBoolean = (value: boolean | null | undefined): number => (value === null ? -1 : value === undefined ? -2 : value ? 1001 : 1000)
const ofRecord = (value: Rec | null | undefined): number => (value === null ? -1 : value === undefined ? -2 : 1000 + value.a)
const ofList = (value: readonly number[] | null | undefined): number => (value === null ? -1 : value === undefined ? -2 : 1000 + value.length)

/* The argument is 0, 1, 2 or 30: at 0 stands `null`, at 1 a value, at 2 `undefined` where the list may hold it, and nothing at 30. */
const numbers = (n: number): readonly MaybeNull[] => [null, n + 7]
const texts = (n: number): readonly (string | null)[] => [null, n > 0 ? "text" : ""]
const booleans = (n: number): readonly (boolean | null)[] => [null, n > 0]
const literals = (n: number): readonly (1 | 2 | null)[] => [null, n > 0 ? 1 : 2]
const records = (n: number): readonly (Rec | null)[] => [null, { a: n }]
const lists = (n: number): readonly (readonly number[] | null)[] => [null, [n, n]]
const nils = (n: number): readonly Nils[] => [null, n, undefined]

export const atNumber = (n: number): number => ofNumber(numbers(n).at(n))
export const atText = (n: number): number => ofText(texts(n).at(n))
export const atBoolean = (n: number): number => ofBoolean(booleans(n).at(n))
export const atLiteral = (n: number): number => ofNumber(literals(n).at(n))
export const atRecord = (n: number): number => ofRecord(records(n).at(n))
export const atList = (n: number): number => ofList(lists(n).at(n))
export const atNils = (n: number): number => ofNumber(nils(n).at(n))
export const atEnd = (n: number): number => ofNumber(numbers(n).at(-2))

export const indexNumber = (n: number): number => ofNumber(numbers(n)[n])
export const indexText = (n: number): number => ofText(texts(n)[n])
export const indexBoolean = (n: number): number => ofBoolean(booleans(n)[n])
export const indexLiteral = (n: number): number => ofNumber(literals(n)[n])
export const indexRecord = (n: number): number => ofRecord(records(n)[n])
export const indexList = (n: number): number => ofList(lists(n)[n])
export const indexNils = (n: number): number => ofNumber(nils(n)[n])

const keyOf = (n: number): string => (n === 0 ? "a" : n === 1 ? "b" : n === 2 ? "c" : "none")
export const getNumber = (n: number): number => ofNumber(new Map<number, MaybeNull>([[0, null], [1, n]]).get(n))
export const getText = (n: number): number => ofText(new Map<string, string | null>([["a", null], ["b", "text"]]).get(keyOf(n)))
export const getBoolean = (n: number): number => ofBoolean(new Map<boolean, boolean | null>([[true, null]]).get(n < 2))
export const getRecord = (n: number): number => ofRecord(new Map<string, Rec | null>([["a", null], ["b", { a: n }]]).get(keyOf(n)))
export const getList = (n: number): number => ofList(new Map<string, readonly number[] | null>([["a", null], ["b", [n]]]).get(keyOf(n)))
export const getNils = (n: number): number => ofNumber(new Map<string, Nils>([["a", null], ["b", n], ["c", undefined]]).get(keyOf(n)))
export const getLiteral = (n: number): number => ofNumber(new Map<string, 1 | 2 | null>([["a", null], ["b", 2]]).get(keyOf(n)))

const byKey = (n: number): Readonly<Record<string, MaybeNull>> => ({ a: null, b: n })
export const keyNumber = (n: number): number => ofNumber(byKey(n)[keyOf(n)])
export const keyNamed = (n: number): number => ofNumber(byKey(n)["a"]) * 10000 + ofNumber(byKey(n)["none"])
export const keyText = (n: number): number => { const r: Readonly<Record<string, string | null>> = { a: null, b: "text" }; return ofText(r[keyOf(n)]) }
export const keyBoolean = (n: number): number => { const r: Readonly<Record<string, boolean | null>> = { a: null, b: n > 0 }; return ofBoolean(r[keyOf(n)]) }
export const keyRecord = (n: number): number => { const r: Readonly<Record<string, Rec | null>> = { a: null, b: { a: n } }; return ofRecord(r[keyOf(n)]) }
export const keyList = (n: number): number => { const r: Readonly<Record<string, readonly number[] | null>> = { a: null, b: [n] }; return ofList(r[keyOf(n)]) }
export const keyNils = (n: number): number => { const r: Readonly<Record<string, Nils>> = { a: null, b: n, c: undefined }; return ofNumber(r[keyOf(n)]) }
export const keyLiteral = (n: number): number => { const r: Readonly<Record<string, 1 | 2 | null>> = { a: null, b: 2 }; return ofNumber(r[keyOf(n)]) }

export const findNumber = (n: number): number => ofNumber(numbers(n).find((_, i) => i === n))
export const findText = (n: number): number => ofText(texts(n).find((_, i) => i === n))
export const findBoolean = (n: number): number => ofBoolean(booleans(n).find((_, i) => i === n))
export const findLiteral = (n: number): number => ofNumber(literals(n).find((_, i) => i === n))
export const findRecord = (n: number): number => ofRecord(records(n).find((_, i) => i === n))
export const findList = (n: number): number => ofList(lists(n).find((_, i) => i === n))
export const findNils = (n: number): number => ofNumber(nils(n).find((_, i) => i === n))
export const findNull = (n: number): number => ofNumber(numbers(n).find((x) => (n > 0 ? x === null : x === 99)))
/* The checker infers a type predicate from the callback. */
export const findPresent = (n: number): number => ofNumber(numbers(n).find((x) => x !== null))
export const findPresentText = (n: number): number => { const found = texts(n).find((x) => x !== null && x.length > 0); return found === undefined || found === null ? -2 : found.length }
type Variant = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: number }
const variants = (n: number): readonly (Variant | null | undefined)[] => [undefined, null, n > 1 ? null : n > 0 ? { _tag: "A", a: n } : { _tag: "B", b: 5 }]
/* A written type predicate, over a union of records. */
export const findVariant = (n: number): number => { const v = variants(n === 0 ? 1 : n).find((x): x is Extract<Variant, { readonly _tag: "A" }> => x !== null && x !== undefined); return v === undefined ? -2 : v.a }

/* What is done with the value. */
export const isNull = (n: number): boolean => numbers(n)[n] === null
export const isUndefined = (n: number): boolean => numbers(n)[n] === undefined
export const isNil = (n: number): boolean => { const value = numbers(n)[n]; return value == null }
export const isNotNull = (n: number): boolean => numbers(n).at(n) !== null
export const gotNull = (n: number): boolean => new Map<string, MaybeNull>([["a", null]]).get(keyOf(n)) === null
export const gotUndefined = (n: number): boolean => new Map<string, MaybeNull>([["a", null]]).get(keyOf(n)) === undefined
export const orElse = (n: number): number => numbers(n)[n] ?? -5
export const atOrElse = (n: number): number => numbers(n).at(n) ?? -5
export const isNumber = (n: number): boolean => { const value = numbers(n)[n]; return value !== null && value !== undefined && typeof value === "number" }
export const isTruthy = (n: number): number => (texts(n)[n] ? 1 : 0)

/* A local, and a read that the checker narrowed. */
export const local = (n: number): number => { const value = numbers(n)[n]; return value === undefined ? -2 : value === null ? -1 : value }
export const localAt = (n: number): number => { const value = numbers(n).at(n); if (value === null) return -1; return value ?? -2 }
export const written = (n: number): number => { let value: number | null | undefined = 3; value = numbers(n)[n]; return ofNumber(value) }
export const narrowedElement = (n: number): number => { const xs = numbers(n); return xs[1] !== null && xs[1] !== undefined ? xs[1] : -1 }
export const narrowedOfNull = (n: number): number => { const xs = numbers(n); return xs[0] !== null ? ofNumber(xs[0]) : -3 }
export const narrowedOfUndefined = (n: number): number => { const xs = numbers(n); if (xs[0] === undefined) return -3; const kept: number | null = xs[0]; return ofNumber(kept) }
export const narrowedToNull = (n: number): number => { const xs = numbers(n); if (xs[0] !== null) return -3; const kept: null = xs[0]; return ofNumber(kept) }
export const narrowedLocal = (n: number): number => { const xs = numbers(n); if (xs[1] === null || xs[1] === undefined) return -3; const kept = xs[1]; return kept }
export const narrowedKey = (n: number): number => { const r = byKey(n); return r["b"] !== null && r["b"] !== undefined ? r["b"] : -1 }
export const narrowedKeyOfNull = (n: number): number => { const r = byKey(n); return r["b"] !== null ? ofNumber(r["b"]) : -3 }
export const asserted = (n: number): number => numbers(n)[1]! + 1
export const assertedLocal = (n: number): number => { const value = numbers(n)[1]!; return value + 1 }

/* An optional chain: an absent receiver gives `undefined`. */
interface Holder { readonly xs: readonly MaybeNull[]; readonly m: ReadonlyMap<string, MaybeNull>; readonly r: Readonly<Record<string, MaybeNull>>; readonly t: readonly [MaybeNull, Nils, number] }
const full = (n: number): Holder => ({ xs: numbers(n), m: new Map<string, MaybeNull>([["a", null], ["b", n]]), r: byKey(n), t: [n > 0 ? n : null, n > 0 ? undefined : null, n] })
const holder = (n: number): Holder | undefined => (n > 1 ? undefined : full(n))
const nullable = (n: number): Holder | null => (n > 1 ? null : full(n))
const small = (i: number): number => { if (i > 1) throw new Error("not reached"); return i }
export const chainIndex = (n: number): number => ofNumber(holder(n)?.xs[n])
export const chainIndexCall = (n: number): number => ofNumber(holder(n)?.xs[small(n)])
export const chainAt = (n: number): number => ofNumber(holder(n)?.xs.at(n))
export const chainGet = (n: number): number => ofNumber(holder(n)?.m.get(keyOf(n)))
export const chainKey = (n: number): number => ofNumber(holder(n)?.r[keyOf(n)])
export const chainFind = (n: number): number => ofNumber(holder(n)?.xs.find((_, i) => i === n))
export const chainFindPresent = (n: number): number => ofNumber(holder(n)?.xs.find((x) => x !== null))
export const chainTuple = (n: number): number => { const t = holder(n)?.t; return ofNumber(t?.[0]) * 10000 + ofNumber(t?.[1]) }
export const chainOfNull = (n: number): number => ofNumber(nullable(n)?.xs[n]) * 10000 + ofNumber(nullable(n)?.m.get(keyOf(n)))
export const chainOrElse = (n: number): number => holder(n)?.xs[n] ?? -5
export const chainOnList = (n: number): number => { const xs = n > 1 ? undefined : numbers(n); return ofNumber(xs?.[n]) }

/* Containers in containers. */
export const mapOfLists = (n: number): number => { const m = new Map<string, readonly MaybeNull[]>([["a", [null, n]]]); return ofNumber(m.get("a")?.[n]) }
export const listOfRecords = (n: number): number => { const xs: readonly { readonly a: MaybeNull }[] = [{ a: null }, { a: n }]; const held = xs[n]; return held === undefined ? -3 : ofNumber(held.a) }
export const listOfMaps = (n: number): number => { const xs = [new Map<string, MaybeNull>([["a", null], ["b", n]])]; return ofNumber(xs[0]?.get(keyOf(n))) }
export const listOfLists = (n: number): number => { const xs: readonly (readonly MaybeNull[])[] = [[null, n]]; return ofNumber(xs[0]?.[n]) }

/* A generic read, at a type that may be `null` beside one that may not. At the first the front end refuses each read that keeps `undefined` beside
 * `T` (TSL-E123, TSL-E246, `element-that-may-be-null-refused`), so there are fewer rows. */
const isThere = <T>(xs: readonly T[], i: number): boolean => xs[i] !== undefined
const isThereAt = <T>(xs: readonly T[], i: number): boolean => xs.at(i) !== undefined
const isKept = <T>(m: ReadonlyMap<string, T>, k: string): boolean => m.get(k) !== undefined
const isKey = <T>(r: Readonly<Record<string, T>>, k: string): boolean => r[k] !== undefined
const isFound = <T>(xs: readonly T[], i: number): boolean => xs.find((_, j) => j === i) !== undefined
const passed = <T>(xs: readonly T[], i: number, use: (value: T | undefined) => number): number => use(xs[i])
const present = <T>(xs: readonly T[], i: number, use: (value: T) => number): number => { const value = xs[i]; return value === undefined ? -9 : use(value) }
const asserts = <T>(xs: readonly T[], use: (value: T) => number): number => use(xs[1]!)
const isNullAt = <T>(xs: readonly T[], i: number): boolean => xs[i] === null
const orOther = <T>(xs: readonly T[], i: number, other: T): T => (xs[i] !== undefined ? xs[i]! : other)
const narrow = <T extends number | null>(xs: readonly T[], i: number): number => { const value = xs[i]; return value === undefined ? -2 : value === null ? -1 : value }
export const thereNull = (n: number): boolean => isThere<MaybeNull>(numbers(n), n)
export const thereNumber = (n: number): boolean => isThere<number>([n, 3], n)
export const thereAtNumber = (n: number): boolean => isThereAt<number>([n, 3], n)
export const keptNumber = (n: number): boolean => isKept<number>(new Map<string, number>([["a", n]]), keyOf(n))
export const keyIsNumber = (n: number): boolean => isKey<number>({ a: n }, keyOf(n))
export const foundNumber = (n: number): boolean => isFound<number>([n, 3], n)
export const passedNumber = (n: number): number => passed<number>([n, 3], n, ofNumber)
export const presentNumber = (n: number): number => present<number>([n, 3], n, ofNumber)
export const assertsNull = (n: number): number => asserts<MaybeNull>(numbers(n), ofNumber)
export const assertsNumber = (n: number): number => asserts<number>([n, 3], ofNumber)
export const narrowNumber = (n: number): number => narrow<number>([n, 3], n)

export const nullAtNull = (n: number): boolean => isNullAt<MaybeNull>(numbers(n), n)
export const nullAtNumber = (n: number): boolean => isNullAt<number>([n, 3], n)
export const otherNull = (n: number): number => ofNumber(orOther<Nils>(numbers(n), n > 0 ? 1 : 7, null))
export const otherNumber = (n: number): number => ofNumber(orOther<number>([n, 3], n, 9))

/* Module constants. */
const TABLE: ReadonlyMap<string, MaybeNull> = new Map<string, MaybeNull>([["a", null], ["b", 4]])
const ROW: readonly MaybeNull[] = [null, 4]
const DICTIONARY: Readonly<Record<string, MaybeNull>> = { a: null, b: 4 }
const STORED = TABLE.get("a")
const PRESENT = TABLE.get("b")
const MISSING = TABLE.get("none")
const AT_STORED = ROW.at(0)
const AT_MISSING = ROW.at(9)
const FOUND = ROW.find((_, i) => i === 0)
const INDEXED = ROW[0]
const NOT_INDEXED = ROW[9]
const KEYED = DICTIONARY["a"]
const NOT_KEYED = DICTIONARY["none"]
export const constantGet = (n: number): number => (n === 0 ? ofNumber(STORED) : n === 1 ? ofNumber(PRESENT) : ofNumber(MISSING))
export const constantAt = (n: number): number => (n === 0 ? ofNumber(AT_STORED) : n === 1 ? ofNumber(FOUND) : ofNumber(AT_MISSING))
export const constantIndex = (n: number): number => (n === 0 ? ofNumber(INDEXED) : ofNumber(NOT_INDEXED))
export const constantKey = (n: number): number => (n === 0 ? ofNumber(KEYED) : ofNumber(NOT_KEYED))
export const readOfConstant = (n: number): number => ofNumber(ROW[n]) * 10000 + ofNumber(TABLE.get(keyOf(n)))

/* A read that is narrowed to one nil, of an element that may hold both (found in review): in a local, in a test and given straight to a function.
 * At 0 the element is `null`, at 1 `undefined`, at 2 it is not there, and at 30 the whole container is not there. */
const held = (n: number): readonly Nils[] => (n === 0 ? [null, 4] : n === 1 ? [undefined, 4] : n === 2 ? [] : [n, 4])
const heldOrNone = (n: number): readonly Nils[] | undefined => (n > 5 ? undefined : held(n))
const pairOrNone = (n: number): readonly [Nils, number] | undefined => (n > 5 ? undefined : [n === 0 ? null : n === 1 ? undefined : n, 4])
interface WithNils { readonly f: readonly Nils[] }
const holderOrNone = (n: number): WithNils | undefined => (n > 5 ? undefined : { f: held(n) })
export const onlyNullLocal = (n: number): number => { const c = held(n); if (c[0] !== null) return 9; const x = c[0]; return x === null ? 1 : 2 }
export const onlyNullGiven = (n: number): number => { const c = held(n); return c[0] !== null ? 9 : ofNumber(c[0]) }
export const onlyNullTested = (n: number): boolean => { const c = held(n); return c[0] === null && c[0] !== undefined }
export const onlyNullReturned = (n: number): number => { const f = (c: readonly Nils[]): Nils => (c[0] === null ? c[0] : 7); return ofNumber(f(held(n))) }
export const onlyUndefinedLocal = (n: number): number => { const c = held(n); if (c[0] !== undefined) return 9; const x = c[0]; return x === undefined ? 1 : 2 }
export const onlyUndefinedGiven = (n: number): number => { const c = held(n); return c[0] !== undefined ? 9 : ofNumber(c[0]) }
export const onlyUndefinedTested = (n: number): boolean => { const c = held(n); return c[0] === undefined && c[0] !== null }
export const chainNullLocal = (n: number): number => { const c = heldOrNone(n); if (c?.[0] !== null) return 9; const x = c?.[0]; return x === null ? 1 : 2 }
export const chainNullGiven = (n: number): number => { const c = heldOrNone(n); return c?.[0] !== null ? 9 : ofNumber(c?.[0]) }
export const chainUndefinedLocal = (n: number): number => { const c = heldOrNone(n); if (c?.[0] !== undefined) return 9; const x = c?.[0]; return x === undefined ? 1 : 2 }
export const chainUndefinedGiven = (n: number): number => { const c = heldOrNone(n); return c?.[0] !== undefined ? 9 : ofNumber(c?.[0]) }
export const chainUndefinedTested = (n: number): boolean => { const c = heldOrNone(n); return c?.[0] === undefined && c?.[0] !== null }
export const chainOutOfRange = (n: number): boolean => heldOrNone(n)?.[7] !== undefined
export const fieldNullLocal = (n: number): number => { const o = holderOrNone(n); if (o?.f[0] !== null) return 9; const x = o?.f[0]; return x === null ? 1 : 2 }
export const fieldUndefinedGiven = (n: number): number => { const o = holderOrNone(n); return o?.f[0] !== undefined ? 9 : ofNumber(o?.f[0]) }
export const memberNullGiven = (n: number): number => { const t = pairOrNone(n); return t?.[0] !== null ? 9 : ofNumber(t?.[0]) }
export const memberNullLocal = (n: number): number => { const t = pairOrNone(n); if (t?.[0] !== null) return 9; const x = t?.[0]; return x === null ? 1 : 2 }
export const memberUndefinedLocal = (n: number): number => { const t = pairOrNone(n); if (t?.[0] !== undefined) return 9; const x = t?.[0]; return x === undefined ? 1 : 2 }
export const atNullLocal = (n: number): number => { const x = held(n).at(0); if (x !== null) return 9; const y = x; return ofNumber(y) }
export const getUndefinedLocal = (n: number): number => { const x = new Map<string, Nils>([["a", held(n)[0]]]).get("a"); if (x !== undefined) return 9; const y = x; return ofNumber(y) }
export const findNullLocal = (n: number): number => { const x = held(n).find((_, i) => i === 0); if (x !== null) return 9; const y = x; return ofNumber(y) }
export const mayBeNullLocal = (n: number): number => { const c = numbers(n); if (c[n] !== null) return 9; const x = c[n]; return x === null ? 1 : 2 }
export const mayBeNullGiven = (n: number): number => { const c = numbers(n); return c[0] !== null ? 9 : ofNumber(c[0]) }
export const mayBeNullUndefined = (n: number): number => { const c = numbers(n); return c[0] !== undefined ? 9 : ofNumber(c[0]) }
export const notUndefinedGiven = (n: number): number => { const c = held(n); return c[0] !== undefined ? ofNumber(c[0]) : 9 }
export const notNullGiven = (n: number): number => { const c = held(n); return c[0] !== null ? ofNumber(c[0]) : 9 }
export const chainNotUndefinedGiven = (n: number): number => { const c = heldOrNone(n); return c?.[0] !== undefined ? ofNumber(c[0]) : 9 }
export const chainNotNullGiven = (n: number): number => { const c = heldOrNone(n); return c?.[0] !== null ? ofNumber(c?.[0]) : 9 }
export const notNullLocal = (n: number): number => { const c = held(n); if (c[0] === null) return 9; const x = c[0]; return ofNumber(x) }
export const presentLocal = (n: number): number => { const c = held(n); if (c[0] === null || c[0] === undefined) return 9; const x = c[0]; return x + 1 }
