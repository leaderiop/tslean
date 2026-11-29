// T-BLT-33: the non-null assertion `!` in two positions. Inside an optional chain the recorded `nonNull` assumption is
// absorbed by the chain's single `Option` (a present chain whose member returns `undefined` is `undefined` in Lean,
// where Node throws a TypeError on the next member access); on a plain operand the model fails on `none`.

export function bangFind(o: { a: number[] } | undefined, t: number): string | undefined {
  return o?.a.find((x) => x > t)!.toFixed()
}

export function bangPlain(xs: number[], t: number): string {
  return xs.find((x) => x > t)!.toFixed()
}
