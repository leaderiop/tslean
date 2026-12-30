// T-P6-273: a file that allows Lean more depth has the line `set_option maxRecDepth …`; here the source has declarations with both of its words as names.
interface set_option { readonly maxRecDepth: number; readonly set_option: number }
interface maxRecDepth { readonly at: set_option }
const made = (n: number): maxRecDepth => ({ at: { maxRecDepth: n, set_option: n + 1 } })
export function set_option(n: number): number { const maxRecDepth = made(n); return maxRecDepth.at.set_option }
export function maxRecDepth(n: number): number { const set_option = made(n).at; return set_option.maxRecDepth + LIMIT.at.maxRecDepth }
const LIMIT: maxRecDepth = made(7)
export function negatedOften(n: number): boolean { return !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!(set_option(n) > maxRecDepth(n) - 7) }
