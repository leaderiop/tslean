/** The functions of `../unchecked-index-uses` that hand on what they read under a key nobody knows. That may be the built-in Function, which makes code out of a
 * text and can write any object, so they refuse the module state of every program that holds them (T-P6-461), and have a program of their own. */
function identity<T>(v: T): T { return v }
export function genericParameter(xs: number[], i: number): number { return identity(xs[i]) }
export function orValue(xs: string[], i: number): string { return xs[i] || "d" }
export function andValue(xs: string[], i: number): string { return xs[i] && "d" }
export function numberParameter(xs: number[], i: number): boolean { return isFinite(xs[i]) }
export function numberOfBoolean(xs: boolean[], i: number): number { return Number(xs[i]) }
export function stringOf(xs: string[], i: number): string { return String(xs[i]) }
export function booleanOf(xs: string[], i: number): boolean { return Boolean(xs[i]) }
