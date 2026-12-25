// T-P6-204: an `unknown` value read after a test, that lands at no `unknown` place: a place of the narrowed type, a type the checker infers
// from the read, an operand. The narrowed `{}` is no evidence of a kind, so each stays refused.

interface Box { readonly v: unknown }
function show(v: unknown): string { return v === undefined ? "undefined" : typeof v }
function box(b: Box): string { return show(b.v) }
function present(_: { readonly v: {} }): boolean { return true }
function first(p: readonly [{}, number]): number { return p[1] }
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function held<T>(b: { readonly v: T }): T { return b.v }
export function narrowedField(xs: unknown[]): boolean { return xs[0] !== null && xs[0] !== undefined ? present({ v: xs[0] }) : false }
export function narrowedParam(x: unknown): boolean { return x !== null && x !== undefined ? present({ v: x }) : false }
export function narrowedMember(xs: unknown[]): number { return xs[0] !== null && xs[0] !== undefined ? first([xs[0], 1]) : 0 }
export function narrowedArm(xs: unknown[], b: boolean): {} { return xs[0] !== null && xs[0] !== undefined ? (b ? xs[0] : 1) : 0 }
export function inferred(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const o = { v: xs[0] }; return box(o) } return "" }
export function typeArgument(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? show(held({ v: xs[0] })) : "" }
export function cast(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? box({ v: xs[0] as {} }) : "" }
export function asserted(xs: unknown[]): string { return xs[0] !== null ? box({ v: xs[0]! }) : "" }
export function defaulted(xs: unknown[]): string { return xs[0] !== null ? box({ v: xs[0] ?? 1 }) : "" }
export function rebound(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { const x = xs[0]; const y = x; return box({ v: y }) } return "" }
export function keyAsserted(x: unknown): string { return isKey(x) ? box({ v: x! }) : "" }
export function keyDefaulted(x: unknown): string { return isKey(x) ? box({ v: x ?? 1 }) : "" }
export function mutable(xs: unknown[]): string { if (xs[0] !== null && xs[0] !== undefined) { let x = xs[0]; x = 1; return box({ v: x }) } return "" }
