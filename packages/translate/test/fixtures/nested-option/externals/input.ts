// T-BLT-15: the element reader that stays an OPAQUE external (no form: `findLast`). The external is typed by the TSIR
// result (`W | undefined`, one level), so no nested option reaches Lean; the probe implements it on the library models.
// `Map#get` is the library row `Map.get` (T-P2-138), whose option is joined with the stored one.

export interface Rec {
  readonly a: number
}

export function lastUndef(xs: (string | undefined)[]): string | undefined {
  return xs.findLast((x) => x === undefined)
}

export function lastIsUndef(xs: (string | undefined)[]): boolean {
  return xs.findLast((x) => x === "b") === undefined
}

export function lookupOr(m: Map<string, number | undefined>, k: string): number {
  return m.get(k) ?? -1
}

export function lookupIsUndef(m: Map<string, number | undefined>, k: string): boolean {
  return m.get(k) === undefined
}

export function lookupRecord(m: Map<string, Rec | undefined>, k: string): number | undefined {
  return m.get(k)?.a
}

export function lastDefined(xs: (string | undefined)[]): string | undefined {
  return xs.findLast((x) => x !== undefined)
}
