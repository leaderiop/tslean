// Record<string, V>
type Dict = Readonly<Record<string, number>>
export function get(d: Dict, k: string): number | undefined { return d[k] }
export function getOr(d: Dict, k: string): number { return d[k] ?? -1 }
export function lit(k: string): number | undefined { const d: Dict = { a: 1, b: 2 }; return d[k] }
export function litKind(k: string): string { const d: Dict = { a: 1 }; return typeof d[k] }
export function runProto(): string { return litKind("toString") + litKind("__proto__") + litKind("constructor") + litKind("a") + litKind("b") }
export function has(k: string): boolean { const d: Dict = { a: 1 }; return k in d }
export function own(k: string): boolean { const d: Dict = { a: 1 }; return Object.hasOwn(d, k) }
export function keys(d: Dict): readonly string[] { return Object.keys(d) }
export function order(): string { const d: Dict = { b: 1, 2: 2, a: 3, 1: 4 }; return Object.keys(d).join() }
export function with1(d: Dict, k: string): string { return Object.keys({ ...d, [k]: 0 }).join() }
export function count(ws: readonly string[]): Record<string, number> { const d: Record<string, number> = {}; for (const w of ws) d[w] = (d[w] ?? 0) + 1; return d }
export function sum(d: Dict): number { let s = 0; for (const v of Object.values(d)) s += v; return s }
export function merge(a: Dict, b: Dict): Dict { return { ...a, ...b } }
export function from(es: readonly (readonly [string, number])[]): Dict { return Object.fromEntries(es) }
export function roundtrip(d: Dict): string { return JSON.stringify(Object.fromEntries(Object.entries(d))) }
export function empty(d: Dict): boolean { return Object.keys(d).length === 0 }
export function protoLit(): string { const d: Dict = { ["__proto__"]: 1, a: 2 }; return Object.keys(d).join() }
