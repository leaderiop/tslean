// T-P6-241: calls of library functions without a model. Of the first ones no argument says what the result holds, and no use does either.
export interface B {
  readonly v: number | undefined
}
export function count(b: B): number {
  return Object.values({ e: b }).length
}
export function entries(b: B): number {
  return Object.entries({ e: b }).length
}
export function named(b: B): number {
  const xs = Object.values({ e: b })
  return xs[0]?.v ?? 1
}
export function assigned(a: { readonly n: number }): number {
  const b = Object.assign({ ...a }, { n: 2 })
  return a.n * 10 + b.n
}
export function inACondition(b: B): number {
  return Object.values({ e: b }).length > 0 ? 1 : 2
}
export function dropped(b: B): number {
  Object.values({ e: b })
  return 1
}
export function inALoop(b: B): number {
  let n = 0
  for (const _ of Object.values({ e: b })) n += 1
  return n
}
export function inALambda(bs: readonly B[]): number {
  return bs.map((b) => Object.values({ e: b }).length).length
}
export function besideAThrow(b: B, n: number): number {
  if (n > 3) throw new RangeError("no")
  return Object.values({ e: b }).length
}
/** The controls: the arguments name every type of the result. */
export function argumentSays(xs: readonly B[]): number {
  return xs.reduceRight<{ readonly k: number }>((a) => a, { k: 1 }).k
}
export function noType(b: B): number {
  return Object.values({ e: 1 }).length + (b.v ?? 0)
}
export function chained(o: { readonly xs?: readonly B[] | undefined }): boolean {
  return o.xs?.reduceRight<{ readonly k: number }>((a) => a, { k: 1 }) === undefined
}
