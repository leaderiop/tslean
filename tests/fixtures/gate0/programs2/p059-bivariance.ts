// parameters of a method are compared loosely
interface Small { readonly a: number }
interface Big extends Small { readonly b: number }
interface Reader { read(x: Small): number }
const readB = (x: Big): number => x.b
const readKind = (x: Big): string => typeof x.b
interface KindOf { of(x: Small): string }
export function viaMethod(): string { const r: Reader = { read: readB }; const f = r.read; return `${f({ a: 1 })}` }
export function kindVia(): string { const r: KindOf = { of: readKind }; const f = r.of; return f({ a: 1 }) }
interface Num { go(x: number): boolean }
const isOne = (x: 1): boolean => x === 1
export function two(): boolean { const n: Num = { go: isOne }; const f = n.go; return f(2) }
interface Opt { go(x: string | undefined): number }
const len = (x: string): number => x.length
export function optLen(): number { const o: Opt = { go: len }; const f = o.go; return f("ab") }
export function optKind(): string { const o: { go(x: string | number): string } = { go: (x: string) => typeof x }; const f = o.go; return f(5) }
const cb = (xs: readonly (string | number)[], f: { go(x: string | number): string }): string => { const g = f.go; return xs.map((x) => g(x)).join() }
export function inMap(): string { return cb([1, "a"], { go: (x: number) => typeof x }) }
