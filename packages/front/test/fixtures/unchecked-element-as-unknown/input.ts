// T-P6-217, with `noUncheckedIndexedAccess` off: what the front end records for a read that lands where `undefined` is a value.

interface Box { readonly v: unknown }
export function carrier(xs: unknown[]): unknown { return xs[0] }
export function carrierName(xs: unknown[]): string { const y = xs[0]; return typeof y }
export function carrierKind(xs: unknown[]): string { return typeof xs[0] === "string" ? xs[0] : "" }
export function optionKind(xs: (number | undefined)[]): number { return xs[0] === undefined ? 0 : xs[0] }
export function optionKey(d: Record<string, string | undefined>, k: string): string { return d[k] !== undefined ? d[k] : "" }
export function optionProperty(d: Record<string, string | undefined>): string { return d.q !== undefined ? d.q : "" }
export function optionChain(xs: (string | undefined)[] | undefined): string { return xs?.[0] !== undefined ? xs[0] : "" }
export function optionOrText(xs: string | (string | undefined)[]): string { return xs[0] !== undefined ? xs[0] : "" }
export function carrierPattern(xs: unknown[]): string { const [a] = xs; return typeof a }
export function undefinedPattern(xs: undefined[]): boolean { const [a] = xs; return a === undefined }
export function voidPattern(xs: void[]): boolean { const [a] = xs; return a === undefined }
export function returned(xs: string[]): unknown { return xs[0] }
export const arrow = (xs: string[]): unknown => xs[0]
export function declared(xs: string[]): unknown { const y: unknown = xs[0]; return y }
export function assigned(xs: string[]): unknown { let y: unknown = 1; y = xs[0]; return y }
export function updated(xs: string[]): unknown { let y: unknown = 1; for (let i = 0; i < 2; y = xs[0]) { i++ } return y }
export function member(xs: string[]): Box { return { v: xs[0] } }
export function item(xs: string[]): readonly [unknown, number] { return [xs[0], 1] }
export function arm(xs: string[], b: boolean): unknown { return b ? xs[0] : 1 }
export function thrown(xs: string[]): number { throw xs[0] }
export function asserted(xs: string[]): unknown { return xs[0] as unknown }
