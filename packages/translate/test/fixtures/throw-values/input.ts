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

/** T-VAL-05: records and unions (a tuple is refused by the front end until T-CHK-06) thrown under the opaque error carrier (the thrown type is not itself one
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
