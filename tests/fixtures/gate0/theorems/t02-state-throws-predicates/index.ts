// module values that an importer can change
export const limits = { max: 3, names: ["a", "b"] }
const hidden = { n: 1 }
export function max(): number { return limits.max }
export function give(): { n: number } { return hidden }
export function secret(): number { return hidden.n }
// library calls that throw
export function rep(s: string, n: number): string { try { s.repeat(n); return "fine" } catch { return "threw" } }
export function rep2(s: string, n: number): boolean { const r = s.repeat(n); return r === s.repeat(n) }
export function withAt(xs: readonly number[], i: number): string { try { const r = xs.with(i, 0); return `${r.length * 0}` } catch { return "threw" } }
export function fixed(x: number, d: number): string { try { const r = x.toFixed(d); return r === "" ? "e" : "fine" } catch { return "threw" } }
// a literal union reached by another text
function of(t: "a" | "b"): number { switch (t) { case "a": return 1; case "b": return 2 } }
function two(t: "a" | "b"): number { return t === "a" ? 1 : 2 }
interface Go { go(t: string): number }
export function kindOf(): string { const g: Go = { go: of }; const f = g.go; return typeof f("c") }
export function viaTwo(): number { const g: Go = { go: two }; const f = g.go; return f("c") }
// a predicate that is wrong
const TABLE = { x: 1, y: 2 } as const
function isKey(s: string): s is "x" | "y" { return s !== "" }
export function look(s: string): string { return isKey(s) ? typeof TABLE[s] : "none" }
interface A { readonly a: number } interface B { readonly b: string }
function isA(v: A | B): v is A { return true }
export function predKind(v: A | B): string { return isA(v) ? typeof v.a : "no" }
// local time
export function hour(t: number): number { return new Date(t).getHours() }
export function offset(t: number): number { return new Date(t).getTimezoneOffset() }
// callbacks
export function applyTwice(f: (x: number) => number): boolean { return f(1) === f(1) }
export function keepLen(f: (xs: number[]) => number): number { const a = [1, 2]; f(a); return a.length }
export function fieldAfter(o: { n: number }, f: () => void): boolean { const x = o.n; f(); return o.n === x }
export function getter(o: { readonly n: number }): boolean { return o.n === o.n || o.n !== o.n }
export function mapSize(m: ReadonlyMap<string, number>, f: () => void): boolean { const k = m.size; f(); return k === m.size }
