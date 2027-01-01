// undefined inside undefined
export function mapGet(m: ReadonlyMap<string, number | undefined>, k: string): string { const v = m.get(k); return v === undefined ? (m.has(k) ? "held" : "none") : String(v) }
export function find(xs: readonly (number | undefined)[]): string { const r = xs.find((x) => x === undefined || x > 1); return String(r) }
export function at(xs: readonly (string | undefined)[], i: number): string { return xs[i] === undefined ? "u" : "v" }
export function len(xs: readonly (number | undefined)[]): number { return xs.length }
export function opt(o: { readonly a?: number | undefined }): string { return `${"a" in o} ${o.a === undefined} ${Object.keys(o).length}` }
export function runOpt(): string { return opt({ a: undefined }) + opt({}) + opt({ a: 1 }) }
export function nul(x: number | null | undefined): string { return `${x === null} ${x === undefined} ${x ?? "d"}` }
export function wrap<T>(x: T): { readonly v: T } { return { v: x } }
export function runWrap(): string { return `${wrap(undefined).v} ${wrap<number | undefined>(undefined).v} ${wrap(null).v}` }
export function first<T>(xs: readonly T[]): T | undefined { return xs[0] }
export function runFirst(): string { const a = first<number | undefined>([undefined]); const b = first<number | undefined>([]); return `${a === b}` }
export function dflt(o: { readonly a?: number | undefined }): number { const { a = 7 } = o; return a }
export function runDflt(): string { return `${dflt({ a: undefined })} ${dflt({})} ${dflt({ a: 0 })}` }
export function spread(o: { readonly a?: number }): string { return JSON.stringify({ a: 1, ...o }) }
export function spreadU(o: { readonly a?: number | undefined }): string { return JSON.stringify({ a: 1, b: 2, ...o }) }
export function runSpread(): string { return spread({}) + spread({ a: 2 }) + spreadU({ a: undefined }) }
