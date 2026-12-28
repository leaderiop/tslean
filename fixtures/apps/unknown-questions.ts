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
 */
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

export const kindOf = (v: unknown): string => typeof v
export const isNull = (v: unknown): boolean => v === null
export const isUndefined = (v: unknown): boolean => v === undefined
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

export const isIn = (xs: readonly unknown[], v: unknown): boolean => xs.includes(v)

/** The same questions, with a value written here that a random draw seldom holds: every case asks for it. */
export const kindsOf = (v: unknown): readonly string[] => [kindOf(undefined), kindOf(null), kindOf(Number.NaN), kindOf(v)]
export const nullValue = (v: unknown): unknown => ownValue({ a: null, b: v }, "a")
export const undefinedIn = (v: unknown): boolean => isIn([null, v], undefined)
export const nullIn = (v: unknown): boolean => isIn([undefined, v], null)
export const nanIn = (v: unknown): boolean => isIn([Number.NaN, v], Number.NaN)
export const ownsUndefined = (v: unknown): boolean => ownsKey({ a: undefined, b: v }, "a")
export const hasUndefined = (v: unknown): boolean => hasKey({ a: undefined, b: v }, "a")

export const itself = (v: unknown): unknown => v
