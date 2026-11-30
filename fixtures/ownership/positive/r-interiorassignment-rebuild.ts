/** R-InteriorAssignment, safe variant: the value is rebuilt and rebound, so the alias keeps the old
 * value in JS as in the model. */

export interface Holder {
  readonly f: number
}

export const aliasKeeps = (): number => {
  let o: Holder = { f: 1 }
  const p = o
  o = { ...o, f: 2 }
  return p.f + o.f
}
