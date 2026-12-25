// T-P0-45: one use of an `unknown` value per refusal reason; each exported declaration is refused (TSL-E101 unless noted; `Holder` maps since T-P0-46).

export const stored: unknown = 1

export interface Holder {
  readonly value: unknown
}

export const truthy = (v: unknown): boolean => (v ? true : false)

export const negated = (v: unknown): boolean => !v

export const same = (v: unknown, w: unknown): boolean => v === w

export const shown = (v: unknown): string => `${v}`

export const asString = (v: unknown): string => String(v)

export const wrapped = (v: unknown): readonly unknown[] => [v]

export const cast = (v: unknown): number => v as number

export const caught = (n: number): boolean => {
  try {
    if (n > 0) throw "x"
    return true
  } catch (e) {
    return typeof e === "string"
  }
}

// `in` over a value that is not an `unknown` one stays outside the subset (TSL-E201); over the carrier it is accepted
// (T-P0-77, `input.ts#hasA`).
export const recordHasA = (r: { readonly a?: number; readonly b: number }): boolean => "a" in r

// A user predicate that narrows to an array of typed elements: the carrier's list holds `unknown` elements.
const isNums = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === "number")

export const firstPlus = (v: unknown): number => {
  if (isNums(v)) {
    const x = v[0]
    return x === undefined ? 0 : x + 1
  }
  return 0
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

// A numeric key on the carrier: only a string key reads an object's own property.
export const numKey = (v: unknown): unknown => (isRec(v) ? v[0] : undefined)

// A thrown `unknown` value (the thrown-value boundary, T-P0-18/T-P0-33).
export const thrown = (v: unknown): number => {
  throw v
}

// The operands of `||` and `??` (truthiness, nullishness of an uninspected value).
export const either = (v: unknown, w: unknown): unknown => v || w

export const orOne = (v: unknown): unknown => v ?? 1

// A typed array the type mapper has no shape for (an element that admits both `null` and `undefined`): refused by the
// checker's element type, not by the mapped one.
const isMixed = (v: unknown): v is (string | null | undefined)[] => Array.isArray(v)

export const mixedLength = (v: unknown): number => (isMixed(v) ? v.length : 0)

// A typed array of objects the type mapper does not shape (`WeakSet`, T-P6-52): the element type is an object, not `any`.
const isDates = (v: unknown): v is WeakSet<object>[] => Array.isArray(v)

export const datesLength = (v: unknown): number => (isDates(v) ? v.length : 0)

// A read narrowed to a union of kinds (`v is string | number`, `v is "a" | "b"`): no one constructor of the carrier
// holds it.
const isSN = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number"

export const snBack = (v: unknown): string | number => (isSN(v) ? v : 0)

const isAB = (v: unknown): v is "a" | "b" => typeof v === "string" && (v === "a" || v === "b")

export const abBack = (v: unknown): string => (typeof v === "string" && isAB(v) ? v : "")

const isOptStr = (v: unknown): v is string | undefined => v === undefined || typeof v === "string"

export const optStrBack = (v: unknown): string | undefined => (isOptStr(v) ? v : undefined)

// Value reads of a value narrowed to a union of kinds that are no inspection (review F8): a pass to a parameter typed at
// the union, a return at the union, a comparison with a literal.
const takesSN = (x: string | number): number => (typeof x === "string" ? x.length : x)

export const snPass = (v: unknown): number => (isSN(v) ? takesSN(v) : 0)

export const snRet = (v: unknown): string | number => {
  if (isSN(v)) return v
  return 0
}

export const snIsA = (v: unknown): boolean => (isSN(v) ? v === "a" : false)

// An arm of a conditional takes the value where the conditional lands, here at `string | number | null` (at `unknown` it is
// passed on, T-P6-204); `??` is no nil test; a return with no declared result type has no `unknown` context.
export const snCond = (v: unknown): string | number | null => (isSN(v) ? v : null)

export const snNullish = (v: unknown): string | number | null => (isSN(v) ? (v ?? null) : null)

export const snInferred = (v: unknown) => {
  if (isSN(v)) return v
  return 0
}

// `in` over the carrier with a key that is not a string (T-P0-77: the form reads a string key; `0 in v` is HasProperty at
// "0", which the form does not take), and over a value narrowed to an array (the carrier's list, not the carrier).
export const zeroIn = (v: unknown): boolean => typeof v === "object" && v !== null && 0 in v

export const lengthIn = (v: unknown): boolean => Array.isArray(v) && "length" in v

// A source `Reflect.has` keeps its realm refusal (TSL-E310): only the `in` operator reaches the row's form.
export const reflectHasA = (v: unknown): boolean => typeof v === "object" && v !== null && Reflect.has(v, "a")

// The `in` object is a local read as the carrier: a holder record's carrier field (T-P0-79) is not one yet (TSL-E201).
interface Boxed {
  readonly value: unknown
}

export const boxedHasA = (b: Boxed): boolean => typeof b.value === "object" && b.value !== null && "a" in b.value

// The key of an `in` over a value that is not the carrier is not lowered: TSL-E201 alone, never its own refusal too.
export const objectKeyIn = (r: { readonly a?: number }, o: object): boolean => String(o) in r

// A carrier `in` whose key refuses keeps the key's own refusal alone (TSL-E219); `in` over a global is no local read
// (TSL-E201).
export const refusedKeyIn = (v: unknown, o: object): boolean => typeof v === "object" && v !== null && String(o) in v

export const globalIn = (): boolean => "a" in globalThis
