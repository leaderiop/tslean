// T-P6-245: the same names read from another module, called, passed as a value and read as constants.
import { instBEqRecord_Holder, instBEqSum_StringOrNumber, instReprRecord_Holder } from "./functions.ts"
import { instReprRecord_Holder as SEVEN } from "./constants.ts"

export function calls(n: number): number {
  return instReprRecord_Holder({ held: n }) + SEVEN
}

export function passed(n: number): number {
  return [n, n + 1].map(instBEqSum_StringOrNumber).reduce((a, b) => a + b, 0) + instBEqRecord_Holder(n)
}
