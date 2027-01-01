export function t(x: number): string { return `${x}` }
export function s(x: number): string { return String(x) }
export function c(x: number): string { return "" + x }
export function len(x: number): number { return `${x}`.length }
export function back(x: number): boolean { return Number(`${x}`) === x }
export function neg(x: number): string { return `${-x}` }
export function js(x: number): string { return JSON.stringify(x) }
export function key(x: number): string { return Object.keys({ [x]: 1 }).join() }
export function consts(): string { return `${1e21} ${1e-7} ${123456789012345680000} ${0.1 + 0.2} ${1 / 3} ${100} ${-0} ${0xff} ${1_000} ${5e-324}` }
export function bool(b: boolean): string { return `${b}` + String(!b) }
export function und(x: number | undefined): string { return `${x}` }
export function nul(x: number | null): string { return `${x}` }
export function join2(xs: readonly (number | null)[]): string { return xs.join("-") }
export function bigs(x: bigint): string { return `${x}` }
