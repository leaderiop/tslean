/** T-P6-327: an interface with a string index signature is a dictionary, as the type literal of the same members. */

export interface Counts { readonly [key: string]: number }
interface Named extends Counts {}
interface Held { readonly counts: Counts }

const code = (key: string): number => key === "1" ? 1 : key === "2" ? 2 : key === "10" ? 3 : key === "b" ? 4 : key === "a" ? 5 : key === "01" ? 6 : key === "__proto__" ? 7 : 8
const order = (counts: Counts): number => Object.entries(counts).reduce((sum, [key]) => sum * 10 + code(key), 0)
const total = (counts: Counts): number => Object.entries(counts).reduce((sum, [, value]) => sum + value, 0)
const at = (counts: Counts, key: string): number => counts[key] ?? -1

export const integersFirst = (n: number): number => order({ b: n, 10: n, "01": n, 2: n, a: n, 1: n })
export const ownProto = (n: number): number => { const counts: Counts = Object.fromEntries([["b", n], ["__proto__", n + 1], ["1", n]]); return order(counts) * 1000 + total(counts) }
export const present = (n: number): number => at({ a: n, 3: 5 }, "a") + at({ a: n, 3: 5 }, "3")
export const absent = (n: number): number => at({ a: n }, "z")
export const inherited = (n: number): number => { const counts: Named = { a: n }; return at(counts, "a") }
export const held = (n: number): number => { const held: Held = { counts: { a: n } }; return at(held.counts, "a") }
export const asRecord = (n: number): number => { const counts: Counts = { a: n, b: 2 }; const record: Readonly<Record<string, number>> = counts; return Object.entries(record).length }
export const none = (n: number): number => { const counts: Counts = {}; return Object.entries(counts).length + n }
