import { parseN, parseImplicit, tick, type N } from "./lib.ts"
export function h17a(): string { const c: { a: number } = JSON.parse('{"a":"s"}'); const n: number = c.a; return typeof n }
export function h17a2(): number { const c: N = JSON.parse('{"a":"s"}'); return c.a }
export function h17a3(): string { const c = JSON.parse('{"a":"s"}') as N; return typeof c.a }
export function h17p(s: string): number { const c: N = JSON.parse(s); return c.a }
export function h17pD(): number { return h17p('{"a":"s"}') }
export function h17m(): string { return typeof parseN('{"a":"s"}').a }
export function h17m2(): string { return typeof parseImplicit('{"a":"s"}').a }
export function h17l(): string { const xs: number[] = JSON.parse('["s"]'); let r = "none"; for (const x of xs) r = typeof x; return r }
export function h17n(): string { const x: number = JSON.parse('"s"'); return typeof x }
export async function h17w(s: string): Promise<string> { await tick(); const c: N = JSON.parse(s); return typeof c.a }
export async function h17wD(): Promise<string> { return await h17w('{"a":"s"}') }
