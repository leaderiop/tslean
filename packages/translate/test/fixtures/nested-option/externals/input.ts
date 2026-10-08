// T-BLT-15: the element readers that stay OPAQUE externals (no form: `findLast`, `Map#get`). The external is typed by the
// TSIR result (`W | undefined`, one level), so no nested option reaches Lean; the probe implements them on the library models.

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
