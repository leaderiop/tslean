// T-P6-183: unary `-` of an operand with no conversion in the model.

interface P { readonly a: number }

export function array(xs: number[]): number { return -xs }
export function tuple(xs: [number, string]): number { return -xs }
export function record(p: P): number { return -p }
export function map(m: Map<string, number>): number { return -m }
export function set(m: Set<string>): number { return -m }
export function fn(f: (n: number) => number): number { return -f }
export function regExp(r: RegExp): number { return -r }
export function bigint(n: bigint): bigint { return -n }
export function union(x: string | number): number { return -x }
