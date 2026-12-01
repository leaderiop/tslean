// T-BLT-13: bracket indexing is a property read, not `.at()`. A negative, fractional,
// NaN, infinite or out-of-range index is `undefined`; it never counts from the end.
export function at1(xs: number[], i: number): number | undefined {
  return xs[i]
}

export function last(xs: number[]): number | undefined {
  return xs[-1]
}

export function strAt(s: string, i: number): string | undefined {
  return s[i]
}

export function strLast(s: string): string | undefined {
  return s[-1]
}

export function orZero(xs: number[], i: number): number {
  return xs[i] ?? 0
}

export function narrowed(xs: number[], i: number): number {
  const x = xs[i]
  if (x === undefined) return -1
  return x
}

export function chainNeg(o: { readonly a: number[] } | undefined): number | undefined {
  return o?.a[-1]
}

export function chainZero(o: { readonly a: number[] } | undefined): number | undefined {
  return o?.a[0]
}

export function chainStr(o: { readonly s: string } | undefined): string | undefined {
  return o?.s[-1]
}

export function optArr(xs: number[] | undefined): number | undefined {
  return xs?.[-1]
}

export function optArrAt(xs: number[] | undefined, i: number): number | undefined {
  return xs?.[i]
}

export function computed(xs: number[], k: number): number | undefined {
  return xs[xs.length - 1 - k]
}

// T-P2-60: a literal NaN index reads nothing (`.at(NaN)` would read index 0).
export function nanLit(xs: number[]): number | undefined {
  return xs[NaN]
}

export function strNanLit(s: string): string | undefined {
  return s[NaN]
}
