/**
 * R-InteriorAssignment (spec 007 §4a): a field assignment through a value an alias holds.
 *
 * JS: `p` and `o` are one object, so `aliasSees()` returns 2. A naive translation rebinds only the
 * root name (`o := { o with f := 2 }`) and `p.f` keeps the stale 1.
 */

export interface Holder {
  f: number
}

export const aliasSees = (): number => {
  const o: Holder = { f: 1 }
  const p = o
  o.f = 2
  return p.f
}
