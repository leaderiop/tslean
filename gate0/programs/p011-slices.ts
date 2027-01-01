// positions that are negative, fractional, swapped or too large
export function sl(s: string, a: number, b: number): string { return `[${s.slice(a, b)}][${s.substring(a, b)}]` }
export function sl1(s: string, a: number): string { return `[${s.slice(a)}][${s.substring(a)}]` }
export function at(s: string, i: number): string { return `${s.at(i) ?? "u"}|${s.charAt(i)}|${s[i] ?? "u"}` }
export function last(s: string): string { return s[s.length - 1] ?? "" }
export function ext(f: string): string { return f.slice(f.lastIndexOf(".") + 1) }
export function stem(f: string): string { return f.slice(0, f.lastIndexOf(".")) }
export function after(s: string, sep: string): string { return s.substring(s.indexOf(sep) + sep.length) }
export function before(s: string, sep: string): string { return s.substring(0, s.indexOf(sep)) }
