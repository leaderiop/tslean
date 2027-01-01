// functions given by the caller and by the library
export function idx(xs: readonly string[]): readonly number[] { return xs.map((x) => parseInt(x)) }
export function idxBare(xs: readonly string[]): readonly number[] { return xs.map(parseInt) }
const two = (a: number, b?: number): number => a + (b ?? 0)
export function extra(): string { return [5, 5].map(two).join() }
export function viaParam(f: (n: number) => number): string { return [5, 5].map(f).join() }
export function runParam(): string { return viaParam(two) }
export function voidCb(f: () => void): boolean { return f() === undefined }
export function runVoid(): boolean { const g = (): number => 5; return voidCb(g) }
export function pushCb(): string { const out: number[] = []; const r = [1, 2].map((x) => out.push(x)); return r.join() }
export function eachRet(): string { const out: number[] = []; [3, 4].forEach((x) => out.push(x)); return out.join() }
export function twice(f: (n: number) => number, x: number): number { return f(f(x)) }
export function runTwice(): number { return twice((n) => n * 3, 2) }
export function compose(fs: readonly ((n: number) => number)[]): (n: number) => number { return (x) => fs.reduce((a, f) => f(a), x) }
export function runCompose(): number { return compose([(n) => n + 1, (n) => n * 2])(3) }
export function counter(): string { let n = 0; const c = { inc: (): number => ++n, get: (): number => n }; c.inc(); c.inc(); return `${c.get()}` }
export function argWrites(f: (xs: number[]) => void): number { const a = [1]; f(a); return a.length }
export function runWrites(): number { return argWrites((xs) => { xs.push(2); xs.push(3) }) }
export function fnEq(f: () => number): boolean { const g = f; return f === g }
export function mapArr(): string { return [1, 2, 3].map((x, i, all) => x * i + all.length).join() }
export function boolF(xs: readonly (string | number | undefined)[]): number { return xs.filter(Boolean).length }
export function strs(xs: readonly number[]): readonly string[] { return xs.map(String) }
