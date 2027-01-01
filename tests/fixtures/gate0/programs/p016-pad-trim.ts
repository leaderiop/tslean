// padding, repeating and white space
export function pad(s: string, n: number, f: string): string { return `[${s.padStart(n, f)}][${s.padEnd(n, f)}]` }
export function two(n: number): string { return String(n).padStart(2, "0") }
export function rep(s: string, n: number): string { try { return s.repeat(n) } catch { return "range" } }
export function trim(s: string): string { return `[${s.trim()}][${s.trimStart()}][${s.trimEnd()}]` }
export function blank(s: string): boolean { return s.trim().length === 0 }
export function table(rows: readonly (readonly [string, number])[]): string { return rows.map(([a, b]) => a.padEnd(6, ".") + String(b).padStart(4)).join("\n") }
