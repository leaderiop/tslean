// T-BLT-12: method calls whose receiver is an optional chain. The call runs only when the chain is present; when it is
// absent the whole chain, the evaluation of the arguments included, is skipped and the value is `undefined`.

export type MaybeNums = number[] | undefined

export function mapped(o: { readonly a: number[] } | undefined): number[] | undefined {
  return o?.a.map((x) => x + 1)
}

export function upper(o: { readonly s: string } | undefined): string | undefined {
  return o?.s.toUpperCase()
}

// `Map#get` already returns `V | undefined`: the absent key and the absent chain are the same `undefined`.
export function lookup(o: { readonly m: Map<string, number> } | undefined, k: string): number | undefined {
  return o?.m.get(k)
}

export function has(o: { readonly st: Set<string> } | undefined, k: string): boolean | undefined {
  return o?.st.has(k)
}

// A set of numbers: the key kind is the element's, read on the payload (the row is the fallible `hasM`).
export function hasNum(o: { readonly ns: Set<number> } | undefined, k: number): boolean | undefined {
  return o?.ns.has(k)
}

export function slice(o: { readonly a: number[] } | undefined, from: number): number[] | undefined {
  return o?.a.slice(from)
}

export function sliceAll(o: { readonly a: number[] } | undefined): number[] | undefined {
  return o?.a.slice()
}

export function includes(o: { readonly a: number[] } | undefined, x: number): boolean | undefined {
  return o?.a.includes(x)
}

export function indexOf(o: { readonly a: number[] } | undefined, x: number): number | undefined {
  return o?.a.indexOf(x)
}

export function found(o: { readonly a: number[] } | undefined, x: number): number | undefined {
  return o?.a.find((y) => y > x)
}

export function atFirst(o: { readonly a: number[] } | undefined): number | undefined {
  return o?.a.at(0)
}

// The argument runs only when the chain is present: absent, `repeat` (which throws a RangeError for a negative count) is
// never called.
export function guarded(o: { readonly a: number[] } | undefined, n: number): number | undefined {
  return o?.a.indexOf("ab".repeat(n).length)
}

// The same, with an argument the model refuses at run time (`x + 0.5` is not an integer): absent, it never runs.
export function lazyArg(o: { readonly a: number[] } | undefined, x: number): number | undefined {
  return o?.a.indexOf(x + 0.5)
}

export function eagerArg(o: { readonly a: number[] }, x: number): number {
  return o.a.indexOf(x + 0.5)
}

export function deep(o: { readonly a?: { readonly b: number[] } } | undefined): number[] | undefined {
  return o?.a?.b.map((x) => x * 2)
}

export function nested(o: { readonly p: { readonly q: string } } | undefined): string | undefined {
  return o?.p.q.toUpperCase()
}

export function single(a: number[] | undefined): number[] | undefined {
  return a?.map((x) => x + 1)
}

export function viaAlias(a: MaybeNums): number[] | undefined {
  return a?.map((x) => x + 1)
}

export function viaIndex(xs: string[], i: number): string | undefined {
  return xs[i]?.toUpperCase()
}

// A call on the value of a call on a chain: the inner result is the outer receiver, still an option.
export function chained(o: { readonly a: number[] } | undefined): boolean | undefined {
  return o?.a.map((x) => x + 1).includes(3)
}

export function plain(o: { readonly a: number[] }): number[] {
  return o.a.map((x) => x + 1)
}
