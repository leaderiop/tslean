/** T-P6-353: a returned value whose type does not show the optional field of the declared result (TSL-E305). */
interface Opt { readonly v: number; readonly z?: number }
interface Small { readonly v: number }
const named: (n: number) => Opt = (n) => { const s: Small = { v: n }; return s }
export function readNamed(n: number): number { return named(n).z ?? 0 }
