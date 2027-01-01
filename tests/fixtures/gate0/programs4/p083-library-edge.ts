// library functions with a model, at their edges
export function rep(s: string, n: number): string { return s.repeat(n) }
export function padS(s: string, n: number, f: string): string { return s.padStart(n, f) }
export function padE(s: string, n: number): string { return s.padEnd(n) }
export function sub(s: string, a: number, b: number): string { return s.substring(a, b) }
export function sli(s: string, a: number, b: number): string { return s.slice(a, b) }
export function idx(s: string, t: string, p: number): number { return s.indexOf(t, p) }
export function last(s: string, t: string): number { return s.lastIndexOf(t) }
export function starts(s: string, t: string, p: number): boolean { return s.startsWith(t, p) }
export function ends(s: string, t: string, p: number): boolean { return s.endsWith(t, p) }
export function inc(s: string, t: string): boolean { return s.includes(t) }
export function code(s: string, i: number): number { return s.charCodeAt(i) }
export function cp(s: string, i: number): number | undefined { return s.codePointAt(i) }
export function ch(s: string, i: number): string { return s.charAt(i) }
export function from(n: number): string { return String.fromCharCode(n) }
export function fromCp(n: number): string { return String.fromCodePoint(n) }
export function spl(s: string, t: string, n: number): readonly string[] { return s.split(t, n) }
export function repl(s: string, a: string, b: string): string { return s.replace(a, b) }
export function replAll(s: string, a: string, b: string): string { return s.replaceAll(a, b) }
export function trimS(s: string): string { return `[${s.trimStart()}|${s.trimEnd()}]` }
export function up(s: string): string { return s.toUpperCase() }
export function low(s: string): string { return s.toLowerCase() }
export function wf(s: string): boolean { return s.isWellFormed() }
export function jn(xs: readonly (string | undefined)[], s: string): string { return xs.join(s) }
export function aSlice(xs: readonly number[], a: number, b: number): readonly number[] { return xs.slice(a, b) }
export function aAt(xs: readonly number[], i: number): number | undefined { return xs.at(i) }
export function aIdx(xs: readonly number[], x: number, p: number): number { return xs.indexOf(x, p) }
export function aInc(xs: readonly number[], x: number): boolean { return xs.includes(x) }
export function aWith(xs: readonly number[], i: number): readonly number[] { return xs.with(i, 9) }
export function aGet(xs: readonly number[], i: number): number | undefined { return xs[i] }
export function fl(xs: readonly number[]): number { return xs.findLastIndex((x) => x > 1) }
export function pInt(s: string): number { return parseInt(s, 10) }
export function pFlo(s: string): number { return parseFloat(s) }
export function num(s: string): number { return Number(s) }
export function isInt(x: number): string { return `${Number.isInteger(x)}${Number.isSafeInteger(x)}${Number.isFinite(x)}` }
export function sign(x: number): boolean { return Object.is(Math.sign(x), x) }
export function rnd(x: number): string { return `${Math.round(x)},${Math.floor(x)},${Math.ceil(x)},${Math.trunc(x)}` }
export function mm(a: number, b: number): string { return `${Math.max(a, b)},${Math.min(a, b)}` }
export function imul(a: number, b: number): number { return Math.imul(a, b) }
export function sq(x: number): number { return Math.sqrt(x) }
export function enc(s: string): string { return encodeURIComponent(s) }
