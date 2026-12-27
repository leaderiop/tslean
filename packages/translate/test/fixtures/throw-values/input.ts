// T-P2-39: thrown values that are not the function's declared error record.
// Every function is checked against a fresh Node run, the thrown value
// against the DRT's own encoding of the JavaScript one
// (`packages/translate/test/throw-values.test.ts`).

export interface A {
  readonly _tag: "A"
  readonly n: number
}
export interface B {
  readonly _tag: "B"
  readonly s: string
}
export type AB = A | B

/** The task's probe. */
export const numThrower = (i: number): number => {
  if (i === 0) {
    throw 7
  }
  return i
}

export function strThrower(i: number): number {
  if (i < 0) throw "negative"
  return i
}

export function boolThrower(i: number): number {
  if (i > 100) throw false
  return i
}

export function listThrower(i: number): number {
  if (i > 100) throw [i, 1]
  return i
}

export function undefThrower(i: number): number {
  if (i > 100) throw undefined
  return i
}

/** A caller that catches the thrown number (the handler inspects nothing). */
export function catchNum(n: number): number {
  try {
    return numThrower(n)
  } catch {
    return -1
  }
}

/** A variant record cast to its union and thrown where the union is the
 * declared error type: the union's constructor. */
export function variantThrower(i: number): number {
  if (i > 0) throw { _tag: "A", n: i } as AB
  return 0
}

export interface Point {
  readonly x: number
  readonly y?: number
  /** `name?: T | undefined` is one `Option T` field, like `name?: T`. */
  readonly z?: number | undefined
}
export interface Wrap {
  readonly inner: AB
  readonly tags: readonly string[]
}

/** T-VAL-05: records and unions thrown under the opaque error carrier (the thrown type is not itself one
 * declared record or union, so the function's error type is `TslValue`) are encoded by the module's `Codec`. */
export function optionalListThrower(i: number): number {
  if (i > 50) throw [{ x: i } as Point]
  if (i > 0) throw [{ x: i, y: i + 1, z: 5 } as Point, { x: 0 } as Point]
  return i
}

/** A list of union values (an unguided capture of the throw gives each variant's record). */
export function unionListThrower(i: number): number {
  if (i > 0) throw [{ _tag: "A", n: i } as AB, { _tag: "B", s: "b" } as AB]
  return i
}

/** A list of records that hold a union and a list. */
export function nestedUnionThrower(i: number): number {
  if (i > 0) throw [{ inner: { _tag: "A", n: i } as AB, tags: ["a", "b"] } as Wrap]
  return i
}

/** No `tsl-value/0` encoding in the library: refused (`TSL-E509`). */
export function nullThrower(i: number): number {
  if (i > 0) throw null
  return i
}

/** Was refused (T-P2-39): a list of records is encoded now (T-VAL-05). */
export function recordListThrower(i: number): number {
  if (i > 0) throw [{ _tag: "A", n: i } as A]
  return i
}

/** F4 (M17): a union whose tag field is `kind`, not `_tag`: the structural encoder spells the declared tag field. */
export interface K1 {
  readonly kind: "K1"
  readonly n: number
}
export interface K2 {
  readonly kind: "K2"
  readonly s: string
}
export type K = K1 | K2

export function kindListThrower(i: number): number {
  if (i > 0) throw [{ kind: "K1", n: i } as K, { kind: "K2", s: "b" } as K]
  return i
}

/** F1: the tag field is declared LAST and the fields of a variant are declared `n`, `m`; the value is built in
 * another order (`m`, `kind`, `n`). Node's untyped capture follows insertion order, Lean's encoder emits the tag
 * first and then the declared order, and the comparator is order-insensitive (it compares record fields by name). */
export interface P1 {
  readonly n: number
  readonly m: number
  readonly kind: "P1"
}
export interface P2 {
  readonly k: string
  readonly kind: "P2"
}
export type PQ = P1 | P2

export function permutedUnionThrower(i: number): number {
  if (i > 0) throw [{ m: i + 1, kind: "P1", n: i } as PQ, { kind: "P2", k: "x" } as PQ]
  return i
}

/** The same shapes with the tag field declared FIRST and the fields declared `m`, `n`: the permuted declaration order. */
export interface Q1 {
  readonly kind: "Q1"
  readonly m: number
  readonly n: number
}
export interface Q2 {
  readonly kind: "Q2"
  readonly k: string
}
export type QQ = Q1 | Q2

export function frontUnionThrower(i: number): number {
  if (i > 0) throw [{ n: i, m: i + 1, kind: "Q1" } as QQ, { k: "x", kind: "Q2" } as QQ]
  return i
}

/** F5: an optional field present with `undefined`: Node's untyped capture keeps `z`, Lean's `optEnc` omits it; the
 * comparator reads the two as one value (EL-COMP-009 §7.4). */
export function undefFieldThrower(i: number): number {
  if (i > 0) throw [{ x: i, z: undefined } as Point]
  return i
}

/** T-VAL-07: a thrown tuple (the front end admits fixed tuples with T-CHK-06) is encoded by its form, like a record
 * or a union: a 2-tuple, a tuple of a tuple, a union in a tuple, a record holding a tuple. */
export function pairThrower(i: number): number {
  if (i > 0) throw [i, "a"] as [number, string]
  return i
}

export function nestedPairThrower(i: number): number {
  if (i > 0) throw [true, [i, "b"] as [number, string], i + 1] as [boolean, [number, string], number]
  return i
}

export function unionTupleThrower(i: number): number {
  if (i > 0) throw [i, { _tag: "A", n: i } as AB] as [number, AB]
  if (i < 0) throw [-i, { _tag: "B", s: "s" } as AB] as [number, AB]
  return i
}

export interface Holder {
  readonly pair: readonly [number, string]
  readonly label: string
}

/** A tuple inside a record (itself inside a list, so the carrier stays opaque). */
export function recordTupleThrower(i: number): number {
  if (i > 0) throw [{ pair: [i, "p"], label: "l" } as Holder]
  return i
}

/** A list of tuples (an array of fixed tuples). */
export function listOfTuplesThrower(i: number): number {
  if (i > 0) throw [[i, "x"], [i + 1, "y"]] as [number, string][]
  return i
}

export function singleThrower(i: number): number {
  if (i > 0) throw [i] as [number]
  return i
}

/** An option member (`string | undefined`, `Option` in Lean) of a thrown tuple: absent and present. */
export function optionTupleThrower(i: number): number {
  if (i > 0) throw [i, i > 5 ? "big" : undefined] as [number, string | undefined]
  return i
}

/** A caller that catches the thrown tuple (the handler inspects nothing). */
export function catchPair(n: number): number {
  try {
    return pairThrower(n)
  } catch {
    return -1
  }
}

// A constant of a type is no field of its Lean record (EL-COMP-018), and Node's value has it: two values that differ there only are two.
type Left = { readonly kind: "l"; readonly side: true; readonly v: number }
type Right = { readonly kind: "r"; readonly side: true; readonly w: number }
const leftOf = (v: number): Left => ({ kind: "l", side: true, v })

export function constantThrower(i: number): number {
  if (i > 0) throw [{ type: "a" as const, v: i }]
  return i
}

export function otherConstantThrower(i: number): number {
  if (i > 0) throw [{ type: "b" as const, v: i }]
  return i
}

export function onlyConstantThrower(i: number): number {
  if (i > 0) throw [{ type: "a" as const }]
  return i
}

export function constantTupleThrower(i: number): number {
  if (i > 0) throw [{ ok: false as const, v: i }, i] as const
  return i
}

export function constantInRecordThrower(i: number): number {
  if (i > 0) throw [{ held: { type: "a" as const, v: i }, n: i }]
  return i
}

/** A union whose variants have a constant beside the tag. */
export function constantUnionThrower(i: number): number {
  const both: readonly (Left | Right)[] = [leftOf(i), { kind: "r", side: true, w: i }]
  if (i > 0) throw both
  return i
}

/** One variant of a declared union: its tag is a constant too. */
export function constantVariantThrower(i: number): number {
  if (i > 0) throw [leftOf(i)]
  return i
}
