/** T-P6-786: `Object.keys`, `Object.values` and `Object.hasOwn` of a string-keyed plain object. */

type Counts = Record<string, number>

const code = (key: string): number => key === "0" ? 1 : key === "2" ? 2 : key === "10" ? 3 : key === "4294967294" ? 4 : key === "4294967295" ? 5 : key === "01" ? 6 : key === "-1" ? 7 : key === "1.5" ? 8 : key === "__proto__" ? 9 : 0
const order = (counts: Counts): number => Object.keys(counts).reduce((sum, key) => sum * 10 + code(key), 1)
const digits = (counts: Counts): number => Object.values(counts).reduce((sum, value) => sum * 10 + value, 1)
const bit = (is: boolean): number => is ? 1 : 0

const TABLE: Readonly<Counts> = { a: 1, 7: 2 }

export const keyOrder = (n: number): number => order({ "4294967295": n, "01": n, "-1": n, "1.5": n, "4294967294": n, 10: n, 0: n, 2: n })
export const valueOrder = (_n: number): number => digits({ b: 1, 10: 2, a: 3, 2: 4, "01": 5 })
export const ownProto = (n: number): number => { const counts: Counts = Object.fromEntries([["b", n], ["__proto__", 5], ["1", 3]]); return order(counts) * 10000 + digits(counts) }
export const computedProto = (_n: number): number => { const counts: Counts = { ["__proto__"]: 4, z: 1 }; return order(counts) * 1000 + digits(counts) }
export const twice = (_n: number): number => { const counts: Counts = Object.fromEntries([["2", 1], ["b", 2], ["2", 3]]); return order(counts) * 1000 + digits(counts) }
export const none = (n: number): number => { const counts: Counts = {}; return Object.keys(counts).length + Object.values(counts).length + n }
export const eachRead = (n: number): number => { const counts: Counts = { b: n, 3: 4 }; let sum = 0; for (const key of Object.keys(counts)) sum = sum * 10 + (counts[key] ?? 0); return sum }
export const undefinedValue = (n: number): number => { const some: Record<string, number | undefined> = { a: undefined, b: n }; return Object.values(some).length * 10 + Object.keys(some).length }
export const own = (n: number): number => { const counts: Counts = { a: n, 7: 1 }; return bit(Object.hasOwn(counts, "a")) + 2 * bit(Object.hasOwn(counts, "7")) + 4 * bit(Object.hasOwn(counts, "07")) + 8 * bit(Object.hasOwn(counts, "toString")) + 16 * bit(Object.hasOwn(counts, "__proto__")) }
export const ownOfProto = (n: number): number => { const counts: Counts = Object.fromEntries([["__proto__", n]]); return bit(Object.hasOwn(counts, "__proto__")) + 2 * bit(Object.hasOwn(counts, "a")) }
export const ownUndefined = (n: number): number => { const some: Record<string, number | undefined> = { a: undefined, b: n }; return bit(Object.hasOwn(some, "a")) + 2 * bit(Object.hasOwn(some, "c")) }
export const ownOfTable = (_n: number): number => bit(Object.hasOwn(TABLE, "7")) + 2 * bit(Object.hasOwn(TABLE, "b"))
