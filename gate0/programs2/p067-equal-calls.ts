// library calls without a model: what they are given must be all that matters
export function fixed(a: number, b: number): boolean { return a.toFixed(2) === b.toFixed(2) }
export function locale(a: number, b: number): boolean { return a.toLocaleString() === b.toLocaleString() }
export function prec(a: number): string { return a.toPrecision(3) }
export function hex(a: number): string { return a.toString(16) }
export function log(a: number): number { return Math.log2(a) }
export function at2(a: number, b: number): number { return Math.atan2(a, b) }
export function norm(s: string): string { return s.normalize("NFC") }
export function joinL(xs: readonly (readonly number[])[]): string { return xs.join("|") }
export function lastIdx(xs: readonly number[], x: number): number { return xs.lastIndexOf(x) }
export function strOfList(xs: readonly number[]): string { return xs.toString() }
export function dateStr(d: Date): string { return d.toISOString() }
export function flat(xs: readonly (readonly number[])[]): readonly number[] { return xs.flat() }
export function revd(xs: readonly number[]): readonly number[] { return xs.toReversed() }
export function cat(a: readonly number[], b: readonly number[]): readonly number[] { return a.concat(b) }
export function name(f: () => number): string { return f.name }
export function arity(f: (a: number, b: number) => number): number { return f.length }
export function src(f: () => number): string { return f.toString() }
export function stack(e: Error): string | undefined { return e.stack }
export function errStr(e: Error): string { return e.toString() }
export function errName(e: Error): string { return e.name }
export function jsonErr(e: Error): string { return JSON.stringify(e) }
export function jsonOf(xs: readonly { readonly a?: number | undefined }[]): string { return JSON.stringify(xs) }
export function jsonList(xs: readonly (number | undefined)[]): string { return JSON.stringify(xs) }
export function sortD(ds: readonly Date[]): readonly Date[] { return ds.toSorted((a, b) => a.getTime() - b.getTime()) }
export function splice(xs: readonly number[]): readonly number[] { return xs.toSpliced(1, 1) }
export function keysList(xs: readonly number[]): string { return [...xs.keys()].join() }
