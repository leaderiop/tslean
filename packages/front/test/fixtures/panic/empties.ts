// T-CHK-20 / T-CHK-13: an empty tuple type and literal. The trust scan asks the checker for the type of the `[]` node, on which
// the checker panics; the adapter answers that panic (T-P6-326), the declaration is refused by kind and every sibling is still extracted. The
// sweep faults every read on this path.
export function emptyOk(): number {
  return 1
}

export function emptyLit(): [] {
  return []
}

export function emptyBodyLit(): number {
  const e: [] = []
  return e.length
}

export const emptyConst: [] = []

export function emptySibling(): number {
  return 2
}

// T-P6-326: an empty list beside an array is dropped from the union, which asks what each member is.
export function emptyBeside(xs: number[] | []): number {
  return xs.length
}

export function neverBeside(xs: number[] | never[]): number {
  return xs.length
}

export function emptyMatch(s: string): number {
  return (s.match(/a/g) ?? []).length
}
