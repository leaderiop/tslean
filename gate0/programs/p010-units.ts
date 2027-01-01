// UTF-16 units and code points
export function parts(s: string): readonly string[] { return [...s] }
export function units(s: string): number { return s.length }
export function points(s: string): number { let n = 0; for (const _ of s) n++; return n }
export function cut(s: string, n: number): string { return s.length > n ? s.slice(0, n) + "…" : s }
export function rev(s: string): string { return s.split("").reverse().join("") }
export function rev2(s: string): string { return [...s].reverse().join("") }
export function first(s: string): string { return `${s.charAt(0)}|${s[0] ?? "none"}|${s.at(0) ?? "none"}` }
export function codes(s: string): readonly number[] { const out: number[] = []; for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); return out }
export function cps(s: string): readonly (number | undefined)[] { const out: (number | undefined)[] = []; for (let i = 0; i <= s.length; i++) out.push(s.codePointAt(i)); return out }
export function glue(a: string, b: string): number { return [...(a + b)].length }
export function past(s: string): boolean { return Number.isNaN(s.charCodeAt(s.length)) }
