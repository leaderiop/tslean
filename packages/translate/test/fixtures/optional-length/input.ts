export function firstLen(xs: number[][]): number {
  return xs[0]?.length ?? 0
}

export function firstStrLen(xs: string[]): number {
  return xs[0]?.length ?? 0
}

export function optLen(o: { readonly a: number[] } | undefined): number {
  return o?.a.length ?? 0
}

export function optStrLen(o: { readonly s: string } | undefined): number {
  return o?.s.length ?? 0
}

export function maybeLen(xs: number[] | undefined): number | undefined {
  return xs?.length
}

export function maybeIsUndefined(xs: number[] | undefined): boolean {
  return xs?.length === undefined
}

export function midLen(o: { readonly items: string[] } | undefined): number {
  return o?.items[0]?.length ?? -1
}

// The index expression of `o?.la[x + 0.5]` is evaluated only when `o` is present
// (it throws `nonIntegral` in Lean); the plain-receiver control must throw.
export function lazyIdx(o: { readonly la: number[] } | undefined, x: number): number | undefined {
  return o?.la[x + 0.5]
}

export function eagerIdx(o: { readonly ea: number[] }, x: number): number | undefined {
  return o.ea[x + 0.5]
}

export function strIdx(o: { readonly ss: string } | undefined, i: number): string | undefined {
  return o?.ss[i]
}

export function chainField(o: { readonly pa: { readonly qa: number } } | undefined): number | undefined {
  return o?.pa.qa
}

export function chainOptField(o: { readonly pb?: { readonly qb: number } } | undefined): number | undefined {
  return o?.pb?.qb
}

export function mapSize(o: { readonly mm: Map<string, number> } | undefined): number | undefined {
  return o?.mm.size
}

export function setSize(o: { readonly st: Set<number> } | undefined): number | undefined {
  return o?.st.size
}
