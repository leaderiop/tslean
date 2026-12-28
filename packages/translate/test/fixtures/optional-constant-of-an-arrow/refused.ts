/** T-P6-353: a returned value whose type does not show the optional field of the declared result (TSL-E305). */
import { farOff } from "./elsewhere.ts"
interface Opt { readonly v: number; readonly z?: number }
interface Small { readonly v: number }
const named: (s: Small) => Opt = (s) => s
export function readNamed(s: Small): number { return named(s).z ?? 0 }
/** A function is there, whatever a test in the type says of it: nothing true can be said of this place (TSL-E116). */
export function gone(): number { if (farOff === undefined) { const f = farOff; return f === undefined ? 1 : 2 } return 0 }
