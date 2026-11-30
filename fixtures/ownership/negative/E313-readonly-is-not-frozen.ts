/**
 * The borrowed-mutation rule (spec 007 §2, TSL-E312): `readonly` is not runtime immutability.
 *
 * JS: the cast removes `readonly` only from the type, so `afterAppend()` is 4. A naive translation
 * treats the `readonly` parameter as a frozen snapshot and returns 3.
 *
 * TSL-E312 has no producer: a write through a parameter is refused by the lowering's receiver rule
 * (TSL-E313) and, with `keepReceiverMutation`, by R-Escape and R-UniqueParam (TSL-E300, TSL-E301).
 */

const append = (xs: readonly number[]): void => {
  (xs as number[]).push(4)
}

export const afterAppend = (): number => {
  const a = [1, 2, 3]
  append(a)
  return a.length
}
