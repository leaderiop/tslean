// module state that nothing of the project writes
export const limits = { max: 3, names: ["a", "b"] }
export const order: readonly string[] = ["x", "y"]
export const ids = new Set(["p", "q"])
export const table = new Map([["a", 1], ["b", 2]])
const hidden = { n: 1 }
export function max(): number { return limits.max }
export function known(s: string): boolean { return ids.has(s) }
export function look(s: string): number { return table.get(s) ?? 0 }
export function count(): number { return order.length }
export function secret(): number { return hidden.n }
export function give(): { n: number } { return hidden }
export function names(): readonly string[] { return limits.names }
export function apply(f: (xs: readonly string[]) => number): number { return f(order) + order.length }
