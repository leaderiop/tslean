export function swap([a, b]: readonly [number, string]): readonly [string, number] { return [b, a] }
export function len(t: readonly [number, string]): number { return t.length }
export function last(t: readonly [number, ...number[]]): number { return t[t.length - 1] ?? 0 }
export function rest(...xs: readonly number[]): number { return xs.length }
export function callRest(xs: readonly number[]): number { return rest(1, ...xs, 2) }
export function restU(): number { return rest() }
export function tail(xs: readonly number[]): readonly number[] { const [, ...r] = xs; return r }
export function headTail(xs: readonly number[]): string { const [h, ...r] = xs; return `${h}:${r.length}` }
export function opt(t: readonly [number, string?]): string { return t[1] ?? "none" }
export function zip(a: readonly number[], b: readonly string[]): readonly (readonly [number, string])[] { const out: (readonly [number, string])[] = []; for (let i = 0; i < a.length; i++) { const x = a[i]; const y = b[i]; if (x !== undefined && y !== undefined) out.push([x, y]) } return out }
export function dfl(a: number, b: number = a + 1, c: number = b * 2): number { return a + b + c }
export function runD(): string { return `${dfl(1)} ${dfl(1, undefined, 5)} ${dfl(1, 5)}` }
export function spreadArgs(t: readonly [number, number]): number { return dfl(...t) }
export function concatL(a: readonly number[], b: readonly number[]): readonly number[] { return [...a, 0, ...b] }
export function toTuple(s: string): readonly [string, number] { return [s, s.length] }
