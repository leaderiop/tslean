/** T-P6-741: an optional parameter that is given `undefined`, in words or by a variable. In Node it is as one that is left out. */
export function splitUpToNothing(n: number): number {
  return "a,b".split(",", undefined).length + n
}
export function splitUpToMaybe(n: number): number {
  const limit: number | undefined = n > 0 ? n : undefined
  return "a,b".split(",", limit).length
}
export function splitUpToGiven(n: number): number {
  return "a,b".split(",", n).length
}
