// Call continuations of an optional chain: a method on `o?.a` has an `Option`
// receiver, which no row accepts. The translator refuses these (TSL-E500)
// instead of emitting Lean that does not elaborate.
export function mapped(o: { readonly a: number[] } | undefined): number[] | undefined {
  return o?.a.map((x) => x + 1)
}

export function upper(o: { readonly s: string } | undefined): string | undefined {
  return o?.s.toUpperCase()
}

export function plain(o: { readonly a: number[] }): number {
  return o.a.length
}
