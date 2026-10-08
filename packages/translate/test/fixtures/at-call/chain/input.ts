// T-BLT-14: `.at()` on the value of an optional chain (T-BLT-12's helper): the call runs on the unwrapped receiver
// inside the `some` branch; an absent chain and an out-of-range index are the same `undefined`.
export function chainLast(o: { readonly a: number[] } | undefined): number | undefined {
  return o?.a.at(-1)
}

export function chainAt(o: { readonly a: number[] } | undefined, i: number): number | undefined {
  return o?.a.at(i)
}

export function chainStr(o: { readonly s: string } | undefined): string | undefined {
  return o?.s.at(-1)
}

export function chainStrAt(o: { readonly s: string } | undefined, i: number): string | undefined {
  return o?.s.at(i)
}

export function optArr(xs: number[] | undefined): number | undefined {
  return xs?.at(-1)
}

// The receiver is an element read, already an option: not wrapped again.
export function headLast(xs: string[]): string | undefined {
  return xs[0]?.at(-1)
}

// The argument is evaluated only when the chain is present: `i + 0.5` is a model failure (not an integer) the chain
// never reaches when it is absent.
export function lazyIdx(o: { readonly a: number[] } | undefined, i: number): number | undefined {
  return o?.a.at(i + 0.5)
}
