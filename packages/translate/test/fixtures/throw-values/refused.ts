// T-VAL-07: a tuple with an optional member and the empty tuple `[]` (C09.19 / T-CHK-20) are refused by the front end
// (TSL-E115): the type mapper takes neither, so a throw of either never reaches the throw encoding (`packages/translate/test/throw-values.test.ts`).

export function optionalPairThrower(i: number): number {
  if (i > 0) throw [i, "a"] as [number, string?]
  return i
}

export function emptyThrower(i: number): number {
  if (i > 0) throw [] as []
  return i
}
