// T-VAL-07: a tuple with an optional member is refused by the front end (TSL-E115), and the empty tuple `[]` (the
// checker panics on its node, C09.19 / T-CHK-20) by TSL-E241, so a throw of either never reaches the throw encoding (`packages/translate/test/throw-values.test.ts`).

export function optionalPairThrower(i: number): number {
  if (i > 0) throw [i, "a"] as [number, string?]
  return i
}

export function emptyThrower(i: number): number {
  if (i > 0) throw [] as []
  return i
}
