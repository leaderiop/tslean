/* T-P6-323: values that the checker types without an `any` of the program. Each exported function takes a case `k` and gives a scalar, which
 * Node and Lean must agree on. */

/* A bigint literal. */
const small = (k: number): bigint => (k === 0 ? 0n : k === 1 ? 1n : k === 2 ? 255n : 9007199254740993n)
const K = 12n
export const text = (k: number): string => `${small(k)}`
export const written = (k: number): string => `${k === 0 ? 0xffn : k === 1 ? 1_000n : k === 2 ? 0o17n : 0b101n}`
export const upper = (k: number): string => `${k === 0 ? 0XFFn : k === 1 ? 0B11n : k === 2 ? 0O7n : 0xdead_beefn}`
export const constant = (k: number): string => `${k === 0 ? K : 3n}`
export const equal = (k: number): boolean => small(k) === 255n
export const unequal = (k: number): string => `${small(k) !== 9007199254740992n} ${small(k) !== 9007199254740993n}`
export const truthy = (k: number): number => (small(k) ? 1 : 0)
const either = (x: 1n | 2n): string => (x === 1n ? "one" : `${x}`)
export const union = (k: number): string => either(k === 0 ? 1n : 2n)
const maybe = (x: 1n | undefined | null): string => (x === undefined ? "u" : x === null ? "n" : `${x}`)
export const nils = (k: number): string => maybe(k === 0 ? undefined : k === 1 ? null : 1n)
const kinds = (x: 7n | "a" | number): string => (typeof x === "bigint" ? `big ${x}` : typeof x === "number" ? `num ${x}` : x)
export const mixed = (k: number): string => kinds(k === 0 ? 7n : k === 1 ? "a" : 7)
const beside = (x: 7n | { readonly a: number }): number => (typeof x === "bigint" ? -1 : x.a)
export const record = (k: number): number => beside(k === 0 ? 7n : { a: k })
type Tagged = { readonly t: 1n; readonly a: number } | { readonly t: 2n; readonly b: string }
const tagged = (x: Tagged): string => (x.t === 1n ? "first" : "second")
const ofTag = (x: Tagged): string => (x.t === 1n ? `a${x.a}` : `b${x.b}`)
export const byTag = (k: number): string => ofTag(k === 0 ? { t: 1n, a: 1 } : { t: 2n, b: "b" })
export const byBigint = (k: number): string => tagged(k === 0 ? { t: 1n, a: 1 } : { t: 2n, b: "b" })
export const element = (k: number): string => { const xs = [1n, 2n] as const; return `${k === 0 ? xs[0] : xs[1]}` }

/* `new Map()` where a map is taken. */
const size = (m: ReadonlyMap<string, number>): number => m.size
export function local(k: number): number { const m: Map<string, number> = new Map(); if (k > 0) m.set("a", k); if (k > 1) m.set("b", k); return m.size * 10 + (m.get("a") ?? 7) }
export const argument = (k: number): number => (k === 0 ? size(new Map()) : k + size(new Map([["a", 1]])))
const made = (): Map<number, string> => new Map()
export const result = (k: number): string => { const m = made(); if (k !== 1) m.set(k, "v"); return m.get(k) ?? "none" }
const holds = (k: number): { readonly m: ReadonlyMap<string, number> } => (k === 0 ? { m: new Map() } : { m: new Map([["a", k]]) })
export const field = (k: number): number => holds(k).m.size
export function branch(k: number): number { const m: Map<string, number> | undefined = k === 0 ? undefined : k === 1 ? new Map() : new Map([["a", k]]); return m === undefined ? -1 : m.size }
const byDefault = (k: number, m: ReadonlyMap<string, number> = new Map()): number => k + m.size
export const defaulted = (k: number): number => (k === 0 ? byDefault(k) : byDefault(k, new Map([["a", k]])))
export function asserted(k: number): number { const m = new Map() as Map<string, number>; if (k > 0) m.set("a", k); return m.get("a") ?? -1 }
export function elements(k: number): number { const ms: readonly ReadonlyMap<string, number>[] = [new Map(), new Map([["a", 5]])]; return ms[k]?.size ?? -1 }
export function orNull(k: number): number { const m: Map<string, number> | null = k > 1 ? null : new Map(); return m?.size ?? -1 }
const some = (k: number): ReadonlyMap<string, number> | undefined => (k > 1 ? new Map([["a", k]]) : undefined)
export function fallback(k: number): number { const m: ReadonlyMap<string, number> = some(k) ?? new Map(); return m.get("a") ?? m.size }
export function otherwise(k: number): number { const m: ReadonlyMap<string, number> = some(k) || new Map(); return m.get("a") ?? m.size }
export function nested(k: number): number { const o: { readonly a: { readonly m: ReadonlyMap<string, number> }; readonly n: number } = { a: k > 1 ? { m: new Map() } : { m: new Map([["a", 1]]) }, n: k }; return o.a.m.size * 10 + o.n }
export function inTuple(k: number): number { const t: readonly [number, ReadonlyMap<string, number>] = [k, new Map()]; return t[0] + t[1].size }
function count<T>(xs: readonly T[]): number { const m: Map<string, T> = new Map(); for (const x of xs) m.set(`${m.size}`, x); return m.size }
export const generic = (k: number): number => count(k === 0 ? [] : [k]) + count(["a", "b"])

/* `let x;`. */
export function bothArms(k: number): number { let y; if (k === 0) y = 1; else y = k + 1; return y }
export function oneArm(k: number): number { let y; if (k > 1) y = k; return y ?? -1 }
export function threeKinds(k: number): string { let y; if (k > 1) y = k; else if (k === 1) y = "a"; return y === undefined ? "u" : typeof y === "number" ? `n${y}` : y }
export function last(k: number): number { let y; for (const x of [1, 2, 3]) if (x <= k) y = x; return y === undefined ? -1 : y }
export function eachTurn(k: number): number { let n = 0; for (const x of [1, 2, 3]) { let y; if (x <= k) y = x; n = n + (y ?? 100) } return n }
export function before(k: number): number { let p; let i = 0; while (i < 4) { if (p !== undefined) i = i + p; p = k; i = i + 1 } return i }
export function updated(k: number): number { let y; y = k; y += 2; y++; return y }
export function noneWritten(k: number): number { let y; return y === undefined ? k : 9 }
export function withNull(k: number): string { let y; if (k === 0) y = null; else if (k === 1) y = 3; return y === null ? "n" : y === undefined ? "u" : `${y}` }
export function ofRecords(k: number): number { let y; if (k > 1) y = { a: k }; return y === undefined ? -1 : y.a }
export function ofBigints(k: number): string { let y; if (k === 0) y = 1n; else y = 2n; return `${y}` }
export function caught(k: number): number { let y; try { if (k === 0) throw new Error("e"); y = k } catch { return y ?? 7 } return y }
export function shadowed(k: number): number { let y; if (k === 0) { const y = "sss"; return y.length } y = k; return y }
export function shorthand(k: number): number { let y; if (k === 0) y = 5; else y = k; const o = { y }; return o.y }
export function onlyShorthand(k: number): number { let y; if (k > 1) y = k; const o = { y }; return o.y ?? -1 }
export function readFirst(k: number): string { let y; const first = y === undefined ? "u" : "v"; y = k; return `${first}${y}` }
export function readFirstNull(k: number): string { let y; const first = y === undefined; if (k > 1) y = null; else y = k; return y === null ? `${first}n` : `${first}${y}` }
export function roundBefore(k: number): string { let y; let s = ""; for (const x of [1, 2, 3]) { s = s + (y === undefined ? "u" : `${y}`); if (x !== k) y = x } return s }
export function copyFirst(k: number): string { let y; const first = y; y = k; return `${first === undefined}${y}` }
export function resetAgain(k: number): string { let y; let s = ""; for (const x of [1, 2, 3]) { if (x === k) y = undefined; else y = x; s = s + (y === undefined ? "u" : `${y}`) } return s }
export function twoNames(k: number): number { let x, y; x = k; if (k > 1) y = x + 10; return y ?? x }
export function inHead(k: number): number { let n = 0; for (let y; n < k; n = n + 1) { y = n; if (y > 1) return 50 } return n }
export function closed(k: number): number { let y; if (k === 0) y = 1; else y = 20; const f = (): number => y; return f() }
