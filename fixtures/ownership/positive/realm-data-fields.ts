/** Realm assumptions 1 to 3, safe variants: a data type of stored fields, read directly, and a
 * user value that only shares a realm name (recognised by resolved origin, never callee text). */

export interface Reading {
  readonly value: number
}

export const readTwice = (r: Reading): number => r.value + r.value

export const shadowedReflect = (r: Reading): number => {
  const Reflect = { value: r.value }
  return Reflect.value
}
