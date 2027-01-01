// state that another file writes
export const settings = { level: 1, names: ["a"] }
export const table: readonly number[] = [1, 2, 3]
export const cache = new Map<string, number>()
const secret: number[] = []
export const view: readonly number[] = secret
export function level(): number { return settings.level }
export function names(): number { return settings.names.length }
export function tableSize(): number { return table.length }
export function cached(k: string): number | undefined { return cache.get(k) }
export function viewSize(): number { return view.length }
export const frozen = Object.freeze({ a: 1 })
export function frozenA(): number { return frozen.a }
const inner = { n: 0 }
export function getInner(): { readonly n: number } { return inner }
export function innerN(): number { return inner.n }
export const fns = { add: (a: number, b: number): number => a + b }
export function callAdd(): number { return fns.add(1, 2) }
