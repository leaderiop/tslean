enum Color { Red = "r", Blue = "b" }
enum Level { Low, High = 5, Top }
const enum Dir { Up = "u" }
type T3 = readonly [number, string, boolean]
export function name(c: Color): string { return c === Color.Red ? "red" : c }
export function lvl(): string { return `${Level.Low} ${Level.Top} ${Level[5]}` }
export function keys(): string { return Object.keys(Color).join() + Object.values(Color).join() }
export function dir(): string { return Dir.Up }
export function tup(t: T3): string { const [a, , c] = t; return `${a}${c}${t.length}${t[1]}` }
export function runTup(): string { return tup([1, "x", true]) }
export function tupJson(t: T3): string { return JSON.stringify(t) }
export function tupList(t: readonly [number, number]): number { let s = 0; for (const x of t) s += x; return s }
export function tupMut(): string { const t: [number, number] = [1, 2]; t[0] = 9; return t.join() }
export function tupSpread(t: readonly [number, number]): readonly number[] { return [...t, 3] }
export function widen(t: readonly [number, number]): number { const l: readonly number[] = t; return l.length }
export function lit(x: "a" | "b" | 1): string { return x === 1 ? "one" : x.toUpperCase() }
const ORDER = ["x", "y", "z"] as const
type O = (typeof ORDER)[number]
export function pos(o: O): number { return ORDER.indexOf(o) }
export function isO(s: string): boolean { return (ORDER as readonly string[]).includes(s) }
