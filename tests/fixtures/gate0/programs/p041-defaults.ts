export function f(a: number, b: number = a + 1, c: number = b * 2): string { return `${a} ${b} ${c}` }
export function run(): string { return f(1) + f(1, undefined, 5) + f(1, 3) }
export function nul(a: number | null = 5): string { return String(a) }
export function runNul(): string { return nul(null) + nul() + nul(undefined) }
export function obj({ x = 1, y = 2 }: { readonly x?: number | undefined; readonly y?: number } = {}): number { return x * 10 + y }
export function runObj(): string { return [obj(), obj({}), obj({ x: undefined }), obj({ x: 0 }), obj({ y: 5 })].join() }
export function fresh(x: number, acc: number[] = []): number { acc.push(x); return acc.length }
export function runFresh(): string { return `${fresh(1)}${fresh(2)}` }
export function rest(a: number, ...r: readonly number[]): string { return `${a} ${r.length} ${r.join()}` }
export function runRest(): string { return rest(1) + rest(1, 2, 3) + rest(...([1, 5] as const)) }
export function arr([a, b = 9, ...r]: readonly (number | undefined)[]): string { return `${a} ${b} ${r.length}` }
export function runArr(): string { return arr([]) + arr([1, undefined, 3]) + arr([1, 2]) }
let calls = 0
export function counted(): number { calls += 1; return calls }
export function len(): number { return f.length }
export function opt(a: string, b?: number): string { return a + (b === undefined ? "none" : b) }
export function swap(): string { let a = 1; let b = 2; [a, b] = [b, a]; return `${a}${b}` }
export function deep({ a: { b: [c] } }: { readonly a: { readonly b: readonly [number, number] } }): number { return c }
