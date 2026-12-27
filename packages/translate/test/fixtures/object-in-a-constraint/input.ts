/** T-P6-406: a literal given to a generic function that knows its fields as `object` keeps its own type, whatever they hold. */
type Names = readonly string[]
interface One { readonly a: number }
interface Report { readonly us: Names; readonly one: One }
const names = (n: number): Names => (n > 1 ? ["a", "b", "c"] : ["a"])

// `Object.freeze` of a literal: its overload has the constraint `{ [idx: string]: U | null | undefined | object }`.
export function list(n: number): number { const us = names(n); const r = Object.freeze({ us }); return r.us.length }
export function written(n: number): number { return Object.freeze({ us: ["a", "b"], n }).us.length + n }
export function map(n: number): number { const m: ReadonlyMap<string, number> = new Map([["a", n]]); const r = Object.freeze({ m }); return r.m.get("a") ?? 7 }
export function set(n: number): boolean { const s: ReadonlySet<number> = new Set([1, 2]); const r = Object.freeze({ s }); return r.s.has(n) }
export function date(n: number): number { const r = Object.freeze({ at: new Date(n) }); return r.at.getTime() }
export function lists(n: number): number { const r = Object.freeze({ rows: [names(n), names(0)] }); return r.rows.map((row) => row.length).reduce((a, b) => a + b, 0) }
export function mixed(n: number): number { const r = Object.freeze({ us: names(n), n, one: { a: n }, none: null }); return r.us.length + r.n + r.one.a }
// The program of the review of T-P6-344.
function frozenReport(texts: Names, n: number): Report { return Object.freeze({ us: texts.map((t) => t + "x"), one: { a: n } }) }
export function report(n: number): number { const r = frozenReport(names(n), n); return r.us.length + r.one.a }
export function reportText(n: number): boolean { return frozenReport(names(n), n).us[0] === "ax" }
export function spread(n: number): number { const r = { ...Object.freeze({ us: names(n), n }), n: 5 }; return r.us.length + r.n }
export function inList(n: number): number { return [n, 2].map((k) => Object.freeze({ us: names(k) })).map((r) => r.us.length).reduce((a, b) => a + b, 0) }

// Generic functions of the program with the same constraints.
function keep<T extends object>(x: T): T { return x }
function keepIndexed<T extends Record<string, object>>(x: T): T { return x }
function keepDeep<T extends { readonly a: { readonly b: object } }>(x: T): T { return x }
function keepEither<T extends { readonly length: number } | object>(x: T): T { return x }
export function kept(n: number): number { return keep(names(n)).length + keep({ us: names(n) }).us.length + keep(new Date(n)).getTime() }
export function keptIndexed(n: number): number { return keepIndexed({ us: names(n) }).us.length }
export function keptDeep(n: number): number { return keepDeep({ a: { b: names(n) } }).a.b.length }
export function keptEither(n: number): number { return keepEither(names(n)).length }
export function keptFrozen(n: number): number { return keep(Object.freeze({ us: names(n) })).us.length }
