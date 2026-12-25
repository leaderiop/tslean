// T-P6-211: a record, so a codec, in a module whose namespace is inside the one of outer.ts.
import { Except } from "../outer.ts"

export interface Q {
  readonly n: number
}

export function viaExcept(q: Q): number {
  return Except(q.n)
}
