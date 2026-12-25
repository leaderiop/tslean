// T-P6-245: constants that have the name of an instance Lean derives for a type of the module.
export type Prim = string | number

export interface Holder {
  readonly held: Prim
}

export const instReprRecord_Holder = 7
export const instBEqRecord_Holder: Holder = { held: 8 }
export const instReprSum_StringOrNumber: Prim = "nine"
export const instBEqSum_StringOrNumber = instReprRecord_Holder + 1

function twice(n: number): number {
  return n * 2
}
/** No type of this module is called `Twice`: the name is judged by its shape. */
export const instReprRecord_Twice = twice

export function sum(n: number): number {
  const held = instBEqRecord_Holder.held
  return n + instReprRecord_Holder + instBEqSum_StringOrNumber + (typeof held === "string" ? 0 : held) + (typeof instReprSum_StringOrNumber === "string" ? 100 : 0) + instReprRecord_Twice(n)
}
