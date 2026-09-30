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

/** No `tsl-value/0` encoding in the library: refused (`TSL-E509`). */
export function nullThrower(i: number): number {
  if (i > 0) throw null
  return i
}

export function recordListThrower(i: number): number {
  if (i > 0) throw [{ _tag: "A", n: i } as A]
  return i
}
