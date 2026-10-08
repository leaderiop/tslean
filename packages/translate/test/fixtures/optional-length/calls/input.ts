// Call continuations of an optional chain: a method on `o?.a` has an `Option`
// receiver. The translator maps the call over it, inside the `some` branch
// (T-BLT-12), instead of applying the call to the `Option`; the values are
// compared with Node in `optional-chain-calls.test.ts`. T-BLT-10 refused these
// shapes (TSL-E500) until then; `optional-length.test.ts` asserts they emit.
export function mapped(o: { readonly a: number[] } | undefined): number[] | undefined {
  return o?.a.map((x) => x + 1)
}

export function upper(o: { readonly s: string } | undefined): string | undefined {
  return o?.s.toUpperCase()
}

export function plain(o: { readonly a: number[] }): number {
  return o.a.length
}
