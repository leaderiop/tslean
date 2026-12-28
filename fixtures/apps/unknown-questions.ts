/**
 * Every question that the subset admits of an `unknown` value, one exported function for each (T-P6-434).
 *
 * A theorem about `v: unknown` is about `TsLean.Unknown`, whose definitions answer these questions. The other modules of the corpus
 * ask several at once, behind a guard that hides the answer of the next: a `typeof null` that is `"null"`, or an `Object.keys` in
 * another order, changed no function of the corpus. Here each answer is what the function returns, so the differential run compares
 * each definition with Node on its own.
 *
 * `v ? a : b`, `!v`, `v === "a"`, `v ?? w` and `v.name` of a value that is still `unknown` are refused; they are asked of the value a
 * test has narrowed.
 *
 * One limit: a function, a symbol and a bigint cannot be drawn, so no case asks the `typeof` of one. `nullArm` and
 * `notNullArm` give back a text, because the harness has no codec for the type `null | string`.
 *
 * `packages/translate/test/unknown-questions.test.ts` holds this module to what the translator can write for an `unknown` value.
 */
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

export const kindOf = (v: unknown): string => typeof v
export const isNull = (v: unknown): boolean => v === null
export const isUndefined = (v: unknown): boolean => v === undefined
export const isNotNull = (v: unknown): boolean => v !== null
export const isNotUndefined = (v: unknown): boolean => v !== undefined
export const isNoText = (v: unknown): boolean => typeof v !== "string"
export const sameKind = (v: unknown, w: unknown): boolean => typeof v === typeof w
export const kindBySwitch = (v: unknown): string => {
  switch (typeof v) {
    case "string":
      return "a text"
    case "undefined":
      return "nothing"
    case "object":
      return "an object or null"
    default:
      return "another"
  }
}
export const isList = (v: unknown): boolean => Array.isArray(v)

/** An own key, or one of `Object.prototype` (`"toString"`). */
export const hasKey = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && k in v
export const hasToString = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && "toString" in v
/** Each standard name of `Object.prototype`, and one it does not have. */
const NAMES: readonly string[] = [
  "constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf",
  "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__", "other",
]
export const standardNames = (v: unknown): readonly boolean[] => NAMES.map((k) => hasKey(v, k))
/** An own key only; the `length` of a list is one. */
export const ownsKey = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, k)
/** The two own keys that a list has beside its elements' indices, or as one: a random key is seldom either. */
export const ownsLength = (v: unknown): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, "length")
export const ownsFirst = (v: unknown): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, "0")
export const keysOf = (v: unknown): readonly string[] => (typeof v === "object" && v !== null ? Object.keys(v) : [])
export const valuesOf = (v: unknown): readonly unknown[] => (typeof v === "object" && v !== null ? Object.values(v) : [])

/** A key that is there; `undefined` can be its value. */
export const ownValue = (v: unknown, k: string): unknown => (isPlainObject(v) && Object.hasOwn(v, k) ? v[k] : "none")
/** Any key: one that is not there is looked up on the prototype, which the model does not do. */
export const anyValue = (v: unknown, k: string): unknown => (isPlainObject(v) ? v[k] : "none")

/** A value that a test has made a `Record` is read as one from there on. */
const names = (r: Readonly<Record<string, unknown>>): readonly string[] => Object.entries(r).map(([k]) => k)
export const namesOf = (v: unknown): readonly string[] => (isPlainObject(v) ? names(v) : [])
export const recordOf = (v: unknown): Readonly<Record<string, unknown>> => (isPlainObject(v) ? v : {})

/** What a test has narrowed the value to. */
export const elementsOf = (v: unknown): number => (Array.isArray(v) ? v.length : -1)
export const firstOf = (v: unknown): unknown => (Array.isArray(v) && v.length > 0 ? v[0] : "none")
export const unitsOf = (v: unknown): number => (typeof v === "string" ? v.length : -1)
export const isText = (v: unknown, s: string): boolean => typeof v === "string" && v === s
export const isNumber = (v: unknown, n: number): boolean => typeof v === "number" && v === n
export const isTrue = (v: unknown): boolean => typeof v === "boolean" && v
export const isTruthyText = (v: unknown): boolean => typeof v === "string" && !!v

/** Each kind read where the test holds, and where its negation fails. */
export const numberArm = (v: unknown): number => (typeof v === "number" ? v : -1)
export const boolArm = (v: unknown): boolean => (typeof v === "boolean" ? v : true)
export const undefinedArm = (v: unknown): undefined | string => (v === undefined ? v : "other")
export const notUndefinedArm = (v: unknown): undefined | string => (v !== undefined ? "other" : v)
export const nullArm = (v: unknown): string => (v === null ? v : "other") ?? "null"
export const notNullArm = (v: unknown): string => (v !== null ? "other" : v) ?? "null"
export const unitsAfterReturn = (v: unknown): number => {
  if (typeof v !== "string") return -1
  return v.length
}
const isLetterA = (v: unknown): v is "a" => typeof v === "string" && v === "a"
export const letterA = (v: unknown): string => (isLetterA(v) ? v : "none")

/** The elements of a list are `unknown` again, and each is asked. */
export const elementAt = (v: unknown, i: number): unknown => (Array.isArray(v) ? v[i] : "none")
export const someNull = (v: unknown): boolean => Array.isArray(v) && v.some((x) => x === null)
export const everyText = (v: unknown): boolean => Array.isArray(v) && v.every((x) => typeof x === "string")
export const kindOfEach = (v: unknown): readonly string[] => (Array.isArray(v) ? v.map((x: unknown) => typeof x) : [])
export const andOne = (v: unknown): readonly unknown[] => (Array.isArray(v) ? [...v, 1] : [])
export const holdsUndefined = (v: unknown): boolean => {
  if (!Array.isArray(v)) return false
  for (const x of v) if (x === undefined) return true
  return false
}

export const isIn = (xs: readonly unknown[], v: unknown): boolean => xs.includes(v)

export const listHas = (v: unknown, x: unknown): boolean => Array.isArray(v) && v.includes(x)

/** Asked again of a value that a test has made a `Record`: Node answers from the value, whatever its type says. */
const plain = (r: Readonly<Record<string, unknown>>): boolean => typeof r === "object" && r !== null && !Array.isArray(r)
export const stillPlain = (v: unknown): boolean => isPlainObject(v) && plain(v)

/** A value with a type of its own becomes `unknown`. */
export const forgotten = (b: boolean, n: number, s: string, xs: readonly string[]): readonly unknown[] => [b, n, s, xs, null, undefined]

/** The same questions, with a value written here that a random draw seldom holds: every case asks for it. */
export const kindsOf = (v: unknown): readonly string[] => [kindOf(undefined), kindOf(null), kindOf(Number.NaN), kindOf(v)]
export const nullValue = (v: unknown): unknown => ownValue({ a: null, b: v }, "a")
export const undefinedIn = (v: unknown): boolean => isIn([null, v], undefined)
export const nullIn = (v: unknown): boolean => isIn([undefined, v], null)
export const nanIn = (v: unknown): boolean => isIn([Number.NaN, v], Number.NaN)
export const ownsUndefined = (v: unknown): boolean => ownsKey({ a: undefined, b: v }, "a")
export const hasUndefined = (v: unknown): boolean => hasKey({ a: undefined, b: v }, "a")

export const itself = (v: unknown): unknown => v
