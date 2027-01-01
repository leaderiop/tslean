// one function for each library call that the model holds only by its name
export function toFixed(a: number, n: number): string { return a.toFixed(n) }
export function toFixed2(a: number): string { return a.toFixed(2) }
export function toPrecision(a: number): string { return a.toPrecision(3) }
export function toExp(a: number): string { return a.toExponential(3) }
export function radix(a: number): string { return a.toString(16) }
export function localeN(a: number): string { return a.toLocaleString() }
export function atan2(a: number, b: number): number { return Math.atan2(a, b) }
export function trig(a: number): number { return Math.sin(a) + Math.cos(a) }
export function sinh(a: number): number { return Math.sinh(a) }
export function cbrt(a: number): number { return Math.cbrt(a) }
export function clz(a: number): number { return Math.clz32(a) }
export function fround(a: number): number { return Math.fround(a) }
export function hypot(a: number, b: number): number { return Math.hypot(a, b) }
export function imul(a: number, b: number): number { return Math.imul(a, b) }
export function log2(a: number): number { return Math.log2(a) }
export function sqrt(a: number): number { return Math.sqrt(a) }
export function exp(a: number): number { return Math.exp(a) }
export function includesF(xs: readonly number[], a: number, i: number): boolean { return xs.includes(a, i) }
export function indexOf(xs: readonly number[], a: number): number { return xs.indexOf(a) }
export function lastIndexOf(xs: readonly number[], a: number): number { return xs.lastIndexOf(a) }
export function joinU(xs: readonly (string | undefined)[], s: string): string { return xs.join(s) }
export function joinN(xs: readonly number[]): string { return xs.join() }
export function toStr(xs: readonly number[]): string { return xs.toString() }
export function reversed(xs: readonly number[]): readonly number[] { return xs.toReversed() }
export function sorted(xs: readonly number[]): readonly number[] { return xs.toSorted() }
export function sortedS(xs: readonly string[]): readonly string[] { return xs.toSorted() }
export function spliced(xs: readonly number[], a: number, n: number): readonly number[] { return xs.toSpliced(a, n, 9) }
export function withA(xs: readonly number[], i: number): readonly number[] { return xs.with(i, 7) }
export function findIndex(xs: readonly number[]): number { return xs.findIndex((x) => x === 1) }
export function findLast(xs: readonly number[]): number | undefined { return xs.findLast((x) => x === 1 || x === 2) }
export function findLastIndex(xs: readonly number[]): number { return xs.findLastIndex((x) => x === 1) }
export function flatMap(xs: readonly number[]): readonly number[] { return xs.flatMap((x) => [x, x]) }
export function reduce(xs: readonly number[]): number { return xs.reduce((a, b) => a * b) }
export function reduceR(xs: readonly number[]): number { return xs.reduceRight((a, b) => a * b, 1) }
export function fromT(s: string): readonly string[] { return Array.from(s) }
export function groupBy(xs: readonly number[]): number { return Map.groupBy(xs, (x) => x === 1).size }
export function charAt(s: string, i: number): string { return s.charAt(i) }
export function charCode(s: string, i: number): number { return s.charCodeAt(i) }
export function codePoint(s: string, i: number): number | undefined { return s.codePointAt(i) }
export function startsP(s: string, t: string, i: number): boolean { return s.startsWith(t, i) }
export function endsP(s: string, t: string, i: number): boolean { return s.endsWith(t, i) }
export function indexS(s: string, t: string, i: number): number { return s.indexOf(t, i) }
export function lastS(s: string, t: string): number { return s.lastIndexOf(t) }
export function wellF(s: string): boolean { return s.isWellFormed() }
export function toWell(s: string): string { return s.toWellFormed() }
export function locCmp(s: string, t: string): number { return s.localeCompare(t) }
export function norm(s: string): string { return s.normalize() }
export function padS(s: string, n: number): string { return s.padStart(n, "ab") }
export function padE(s: string, n: number): string { return s.padEnd(n) }
export function repeat(s: string, n: number): string { return s.repeat(n) }
export function repl(s: string, a: string, b: string): string { return s.replace(a, b) }
export function replA(s: string, a: string, b: string): string { return s.replaceAll(a, b) }
export function slice(s: string, a: number, b: number): string { return s.slice(a, b) }
export function substring(s: string, a: number, b: number): string { return s.substring(a, b) }
export function lower(s: string): string { return s.toLowerCase() }
export function upper(s: string): string { return s.toUpperCase() }
export function locLow(s: string): string { return s.toLocaleLowerCase() }
export function fromCC(a: number): string { return String.fromCharCode(a) }
export function fromCP(a: number): string { return String.fromCodePoint(a) }
export function concatT(s: string, t: string): string { return s.concat(t, s) }
export function substr(s: string, a: number): string { return s.trimStart().substring(a) }
export function dateS(t: number): string { return new Date(t).toUTCString() }
export function dateL(t: number): string { return new Date(t).toString() }
