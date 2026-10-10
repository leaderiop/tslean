// T-CHK-20 / T-CHK-13: an empty tuple type and literal. The trust scan asks the checker for the type of the `[]` node, and the checker panics
// on it; the declaration is refused by kind (or extracted) and every sibling is still extracted. The sweep faults every read on this path.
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
