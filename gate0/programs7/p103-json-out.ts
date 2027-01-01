// JSON of values that the program builds
export function num(a: number): string { return JSON.stringify({ a }) }
export function opt(a: number | undefined): string { return JSON.stringify({ a, b: 1 }) }
export function optK(b: boolean): string { const o: { a?: number; readonly c: number } = b ? { a: 1, c: 2 } : { c: 2 }; return JSON.stringify(o) }
export function list(a: number | undefined): string { return JSON.stringify([a, null, 1]) }
export function top(a: string | undefined): string { return String(JSON.stringify(a)) }
export function txt(s: string): string { return JSON.stringify(s) }
export function nest(s: string, n: number): string { return JSON.stringify({ z: { y: [s, { n }] }, a: true }) }
export function intK(): string { return JSON.stringify({ b: 1, 2: 2, a: 3, 1: 4 }) }
export function date(t: number): string { return JSON.stringify({ d: new Date(t) }) }
export function mp(): string { return JSON.stringify({ m: new Map([["a", 1]]), s: new Set([1]) }) }
export function fn(): string { return JSON.stringify({ f: () => 1, a: 1 }) }
export function ind(s: string): string { return JSON.stringify({ s, l: [], o: {} }, null, 2) }
export function tj(): string { return JSON.stringify({ toJSON: () => "x", a: 1 }) }
export function spread(s: string): string { const b = { s, n: 1 }; return JSON.stringify({ ...b, n: 2, t: 3 }) }
export function spread2(s: string): string { const b = { n: 1, s }; return JSON.stringify({ t: 0, ...b, s: "q" }) }
export function dict(s: string): string { const d: Record<string, number> = { b: 1, a: 2 }; return JSON.stringify(d) + s }
export function proto(): string { return JSON.stringify({ ["__proto__"]: 1, b: 2 }) }
export function big(n: number): string { return JSON.stringify([n, -n, n * 2]) }
export function parsed(s: string): string { const v: unknown = JSON.parse(s); return Array.isArray(v) ? `list ${v.length}` : v === null ? "null" : typeof v }
export function parsedK(s: string): string { const v: unknown = JSON.parse(s); return typeof v === "string" ? v : typeof v === "number" ? `${v}` : "other" }
