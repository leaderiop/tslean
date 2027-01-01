// numbers as texts
export function text(x: number): string { return `${x}` }
export function plus(x: number): string { return "" + x + 1 }
export function plus2(x: number): string { return x + 1 + "" }
export function key(x: number): string { const r: Record<string, string> = {}; r[String(x)] = "v"; return Object.keys(r)[0]! }
export function literals(): string { return `${1e21} ${1e-7} ${0.000001} ${123456789012345680000} ${5e-324} ${0xff} ${1_000_000} ${0o17} ${0b101} ${1e300 * 10} ${0.1 + 0.2}` }
export function json(x: number): string { return JSON.stringify({ x, l: [x] }) }
export function len(x: number): number { return String(x).length }
export function digits(x: number): readonly string[] { return [...String(x)] }
