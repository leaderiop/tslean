// what a template or + makes of a value
export function t(x: string | undefined | null): string { return `<${x}>` }
export function b(x: boolean): string { return `${x}` + x }
export function n(x: number | undefined): string { return "v" + x }
export function list(xs: readonly (number | undefined | null)[]): string { return xs.join("-") }
export function nested(xs: readonly (readonly number[])[]): string { return xs.join(";") }
export function str(x: string | number | boolean | null | undefined): string { return String(x) }
export function add(a: string | number, b: number): string { return typeof a === "string" ? a + b : String(a + b) }
export function order(a: number, b: number, s: string): string { return a + b + s + a + b }
