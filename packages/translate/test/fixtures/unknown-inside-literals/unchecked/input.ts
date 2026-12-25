// T-P6-204, with `noUncheckedIndexedAccess` off: an element that may be absent is `undefined`, one of the values of `unknown`.

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }
function box(b: { readonly v: unknown }): string { return show(b.v) }
function pair(p: readonly [unknown, unknown]): string { return `${show(p[0])},${show(p[1])}` }
export function untested(xs: unknown[]): string { return box({ v: xs[0] }) }
export const UNTESTED_STR = untested(["a", "b"])
export const UNTESTED_NUL = untested([null, null])
export function tested(xs: unknown[]): string { return xs[0] !== null ? box({ v: xs[0] }) : "null!" }
export const TESTED_STR = tested(["a", "b"])
export const TESTED_NUL = tested([null, null])
function member(xs: unknown[], y: unknown): string { return xs[0] !== null && xs[0] !== undefined ? pair([xs[0], y]) : "nil" }
export const MEMBER_STR = member(["a", "b"], 1)
export const MEMBER_NUL = member([null, null], 1)
export const MEMBER_ABSENT = member([], 1)
function arm(xs: unknown[], b: boolean): string { return xs[0] !== null ? show(b ? xs[0] : 1) : "null!" }
export const ARM_STR = arm(["a", "b"], true)
export const ARM_NUL = arm([null, null], true)
export const ARM_ABSENT = arm([], true)
function kind(xs: unknown[]): string { return typeof xs[0] === "string" ? box({ v: xs[0] }) : "no" }
export const KIND_STR = kind(["a", "b"])
export const KIND_NUL = kind([null, null])
export const KIND_ABSENT = kind([])
function passed(xs: unknown[]): string { return xs[0] !== null ? show(xs[0]) : "null!" }
export const PASSED_STR = passed(["a", "b"])
export const PASSED_NUL = passed([null, null])
export const PASSED_ABSENT = passed([])
