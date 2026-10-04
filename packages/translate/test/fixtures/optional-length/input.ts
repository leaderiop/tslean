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
