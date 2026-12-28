/** T-P6-353: a returned value whose type does not show the optional field of the declared result (TSL-E305). */
interface Opt { readonly v: number; readonly z?: number }
interface Small { readonly v: number }
const named: (s: Small) => Opt = (s) => s
export function readNamed(s: Small): number { return named(s).z ?? 0 }
