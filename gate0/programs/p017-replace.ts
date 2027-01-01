// replacement texts
export function first(s: string, a: string, b: string): string { return s.replace(a, b) }
export function every(s: string, a: string, b: string): string { return s.replaceAll(a, b) }
export function rx(s: string, b: string): string { return s.replace(/(a)(x)?/g, b) }
export function named(s: string, b: string): string { return s.replace(/(?<y>\d+)-(?<m>\d+)/, b) }
export function swap(s: string): string { return s.replace(/(\w+) (\w+)/, "$2 $1") }
export function fn(s: string): string { return s.replace(/(b)?c/g, (m, g, at) => `<${m}|${g}|${at}>`) }
export function empty(s: string): string { return s.replace(/x*/g, "-") }
export function esc(s: string): string { return s.replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;")) }
export function squeeze(s: string): string { return s.replace(/\s+/g, " ").trim() }
