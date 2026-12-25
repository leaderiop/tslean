// T-P6-245: a module whose namespace is inside the one of functions.ts, with types and so instances of the same names.
import { instBEqSum_StringOrNumber, instReprRecord_Holder } from "../functions.ts"

export type Prim = string | number

export interface Holder {
  readonly held: Prim
}

export function viaOuter(h: Holder): number {
  return instReprRecord_Holder(h) + instBEqSum_StringOrNumber(5)
}
