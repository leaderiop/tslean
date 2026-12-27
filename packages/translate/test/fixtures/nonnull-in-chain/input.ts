// T-BLT-33, T-P6-308: the non-null assertion `!` in two positions. In both the model fails where the asserted value is absent and Node throws a
// TypeError on the next member access; inside an optional chain, an absent receiver skips it.

export function bangFind(o: { a: number[] } | undefined, t: number): string | undefined {
  return o?.a.find((x) => x > t)!.toFixed()
}

export function bangPlain(xs: number[], t: number): string {
  return xs.find((x) => x > t)!.toFixed()
}
