// T-P0-45: inspected `unknown` values. Every declaration of this file is extracted (except `Tagged` and `withParams`
// at the end, a record that stores an `unknown`); `refused.ts` holds one refused use per refusal reason.
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null

export const lengthOf = (value: unknown): number | undefined => {
  if (Array.isArray(value)) return value.length;
  if (typeof value === "string") return value.length;
  return undefined;
};

export const containsValue = (value: unknown, needle: unknown): boolean => {
  if (Array.isArray(value)) return value.includes(needle);
  if (typeof value === "string" && typeof needle === "string") return value.includes(needle);
  return false;
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const getByPathAt = (current: unknown, parts: ReadonlyArray<string>, i: number): unknown | undefined => {
  if (i >= parts.length) return current
  if (isPlainRecord(current)) {
    if (typeof current === "object" && current !== null && !Array.isArray(current)) {
      const part = parts[i]!
      if (!Object.hasOwn(current, part)) return undefined
      return getByPathAt(current[part], parts, i + 1)
    }
    return undefined
  }
  return undefined
}

export const getByPath = (input: unknown, path: string): unknown | undefined =>
  path === "" ? input : getByPathAt(input, path.split("."), 0)

const exceedsJsonDepthRec = (value: unknown, maxDepth: number, depth: number): boolean => {
  if (depth > maxDepth) return true
  if (Array.isArray(value)) return value.some((c) => exceedsJsonDepthRec(c, maxDepth, depth + 1))
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.values(value).some((v) => exceedsJsonDepthRec(v, maxDepth, depth + 1))
  }
  return false
}

export const exceedsJsonDepth = (root: unknown, maxDepth: number): boolean => exceedsJsonDepthRec(root, maxDepth, 0)

export const isMissing = (v: unknown): boolean => v === undefined

export const numberOr = (v: unknown, fallback: number): number => (typeof v === "number" ? v : fallback)

export const flagOf = (v: unknown): boolean => typeof v === "boolean" && v

export const keysOf = (v: unknown): readonly string[] => (isObject(v) ? Object.keys(v) : [])

export const hasKey = (v: unknown, key: string): boolean => isObject(v) && Object.hasOwn(v, key)

export const kindOf = (v: unknown): string => typeof v

// A record that stores an `unknown` passes it through: refused TSL-E101 at the field until T-P0-46 admitted it.
export interface Tagged {
  readonly _tag: string
  readonly params?: unknown
}

export const withParams = (name: string, params?: unknown): Tagged => ({
  _tag: name,
  ...(params === undefined ? {} : { params }),
})

// Reads narrowed to `null`, `undefined` and a literal kind (a user predicate `v is "a"`).
export const nullBack = (v: unknown): null | number => {
  if (v === null) return v
  return 0
}

export const undefBack = (v: unknown): number | undefined => {
  if (v === undefined) return v
  return 1
}

const isA = (v: unknown): v is "a" => typeof v === "string" && v === "a"

export const litBack = (v: unknown): string => (isA(v) ? v : "")

// Reads narrowed to a number literal and a boolean literal (`v is 1`, `v is true`).
const isOne = (v: unknown): v is 1 => typeof v === "number" && v === 1

export const oneBack = (v: unknown): number => (isOne(v) ? v : 0)

const isTrue = (v: unknown): v is true => typeof v === "boolean" && v === true

export const tBack = (v: unknown): boolean => (isTrue(v) ? v : false)

// Inspections of a value narrowed to a union of kinds (review F8): `typeof`, `=== null` / `=== undefined`,
// `Array.isArray`, a pass to an `unknown` parameter, `includes` and a return at `unknown` read the carrier whatever the
// narrowing, so they are admitted where a value read at the union (`refused.ts#snBack`) is not.
export const strOrNumLen = (v: unknown): number => {
  if (typeof v === "string" || typeof v === "number") return typeof v === "string" ? v.length : v
  return 0
}

export const strOrNull = (v: unknown): number => {
  if (typeof v === "string" || v === null) return v === null ? 0 : v.length
  return 1
}

const isStrOrNum = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number"

export const snKind = (v: unknown): number => (isStrOrNum(v) ? (typeof v === "string" ? 1 : 2) : 0)

// Parentheses are looked through.
export const snParen = (v: unknown): number => (isStrOrNum(v) ? ((v) === null ? 3 : typeof (v) === "string" ? 1 : 2) : 0)

export const snUndef = (v: unknown): boolean => (isStrOrNum(v) || v === undefined ? v === undefined : false)

export const snIsArray = (v: unknown): boolean => (isStrOrNum(v) ? Array.isArray(v) : true)

export const snPlain = (v: unknown): boolean => (isStrOrNum(v) ? isPlainObject(v) : false)

export const snFound = (xs: unknown, v: unknown): boolean => (Array.isArray(xs) && isStrOrNum(v) ? xs.includes(v) : false)

export const snOrNull = (v: unknown): unknown => {
  if (isStrOrNum(v)) return v
  return null
}

// The same for an array of typed elements (`v is number[]`): `typeof` of it reads the carrier.
const isNumList = (v: unknown): v is number[] => Array.isArray(v)

export const numListKind = (v: unknown): string => (isNumList(v) ? typeof v : "none")

// An array of elements the type mapper does not shape (`Date[]`): `typeof` of it reads the carrier.
const isDateList = (v: unknown): v is Date[] => Array.isArray(v)

export const dateListKind = (v: unknown): string => (isDateList(v) ? typeof v : "none")

// `!==` of a value narrowed to a union of kinds against `null` / `undefined` is an inspection too (review F10).
export const snNotNull = (v: unknown): boolean => (isStrOrNum(v) ? v !== null : false)

export const snNotUndef = (v: unknown): boolean => (isStrOrNum(v) ? v !== undefined : true)

// `===` / `!==` of the carrier against an operand that is not a nil constant but whose TYPE is `null` / `undefined`
// (review F9): a parameter typed `null` or `undefined`, a constant bound to `null`, an `unknown` or optional read
// narrowed to a nil, on either side. That operand holds its one nil value, so the comparison is a nil test.
export const nullParam = (v: unknown, n: null): boolean => v === n

export const nullParamFirst = (v: unknown, n: null): boolean => n !== v

export const undefParam = (v: unknown, u: undefined): boolean => v !== u

const NIL = null

export const nullConst = (v: unknown): boolean => v === NIL

export const nullVarPlain = (v: unknown, w: unknown): boolean => (w === null ? v === w : false)

export const optCmp = (v: unknown, o: string | undefined): boolean => (o === undefined ? v === o : false)

export const nullVar = (v: unknown, w: unknown): boolean => (isStrOrNum(v) && w === null ? v === w : false)

// The same comparison of a value that is not the carrier keeps its own emission (an option's `isNone`).
export const optUndefParam = (o: string | undefined, u: undefined): boolean => o === u

export const optUndefParamFirst = (o: string | undefined, u: undefined): boolean => u !== o

// Two operands typed `null` and `undefined`: different values, whatever their form (`null === undefined` is false).
export const nilPair = (n: null, u: undefined): boolean => n === u

// `k in v` over the carrier narrowed to an object (T-P0-77): HasProperty, own keys and the `Object.prototype` keys
// (`TsLean.Unknown.hasProperty`); a literal key, a key parameter, and a branch the `in` narrows reading `v` as the carrier.
export const hasA = (v: unknown): boolean => typeof v === "object" && v !== null && "a" in v

export const hasKeyIn = (v: unknown, k: string): boolean => typeof v === "object" && v !== null && (k in v)

export const keysIfA = (v: unknown): readonly string[] => (typeof v === "object" && v !== null && "a" in v ? Object.keys(v) : [])

export const hasAParen = (v: unknown): boolean => typeof v === "object" && v !== null && "a" in (v)

export const localHasA = (o: unknown): boolean => {
  const v: unknown = o
  return typeof v === "object" && v !== null && "a" in v
}

// A value a predicate narrowed to a union of object kinds is read as the carrier by its `in` (an array among them: a model
// failure where the carrier erased the answer).
const isObjOrList = (v: unknown): v is { readonly a: number } | readonly unknown[] => typeof v === "object" && v !== null

export const unionIn = (v: unknown): boolean => isObjOrList(v) && "a" in v
