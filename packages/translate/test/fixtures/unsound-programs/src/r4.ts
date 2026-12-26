// JSON, catch, records by key, tuples
import { tick, type N } from "./lib.ts"
export function j1(s: string): string { try { const c = JSON.parse(s) as N; return "ok" } catch (e) { return "bad" } }
export function j1D(): string { return j1('{"a":"s"}') }
export function j1E(): string { return j1('{') }
export function j2(s: string): string { return JSON.stringify(JSON.parse(s) as N) }
export function j2D(): string { return j2('{"b":2,"a":1}') }
export function j3(s: string): number { return Object.keys(JSON.parse(s) as N).length }
export function j3D(): number { return j3('{"b":2,"a":1}') }
export function j4(s: string): number { const c = JSON.parse(s) as { readonly a: number; readonly b?: number }; return c.b ?? -1 }
export function j4D(): number { return j4('{"a":1,"b":null}') }
export function j5(s: string): string { const c = JSON.parse(s) as number[]; let r = "none"; for (const x of c) r = typeof x; return r }
export function j5D(): string { return j5('["s"]') }
export function j6(s: string): string { const c = JSON.parse(s) as { readonly k: "p"; readonly x: number } | { readonly k: "q"; readonly y: number }; return c.k === "p" ? "p" : "q" }
export function j6D(): string { return j6('{"k":"z"}') }
export function j7(s: string): number { const c = JSON.parse(s) as Record<string, number>; return c["length"] ?? -1 }
export function j7D(): number { return j7('[1,2]') }
export function j8(s: string): boolean { const c = JSON.parse(s) as { readonly t: "A"; readonly v: number }; return c.t === "A" }
export function j8D(): boolean { return j8('{"t":"Q","v":1}') }
export function j9(s: string): number { const x = JSON.parse(s) as number; return x }
export function j9D(): number { return j9("1.5") }
export function j9E(): number { return j9("-0") }
export function j10(s: string): number { const x = JSON.parse(s) as readonly [number, number]; return x.length }
export function j10D(): number { return j10("[1]") }
export function j10E(): number { return j10("[1,2,3]") }
export function j11(s: string): number { const x = JSON.parse(s) as N | null; return x === null ? 0 : x.a }
export function j11D(): number { return j11('{"a":3,"a":4}') }
export function c1(): string { try { throw "s" } catch (e) { return typeof (e as Error).message } }
export function c2(f: () => number): string { try { return String(f()) } catch (e) { const m: string = (e as Error).message; return m } }
export function c2D(): string { return c2(() => { throw "s" }) }
export function c3(): number { try { throw "s" } catch (e) { return (e as string).length } }
export function c4(): number { try { throw { code: 4 } } catch (e) { return (e as { code: number }).code } }
export function c5(): string { try { throw { code: "x" } } catch (e) { return typeof (e as { code: number }).code } }
export function r1(t: string): number { const r: Record<"a" | "b", number> = { a: 1, b: 2 }; return r[t as "a" | "b"] }
export function r1D(): number { return r1("q") }
export function r2(k: "a" | "b"): number { const r = { a: 1, b: 2 } as const; return r[k] }
export function r2D(): number { const isK = (s: string): s is "a" | "b" => true; const s: string = "q"; return isK(s) ? r2(s) : -1 }
enum SE { A = "a", B = "b" }
export function e1(t: string): number { const e = t as SE; switch (e) { case SE.A: return 1; case SE.B: return 2 } }
export function e1D(): number { return e1("z") }
export function e2(e: SE): string { return e === SE.A ? "A" : "B" }
export function e2D(): string { return e2("z" as SE) }
export function m1(m: ReadonlyMap<string, string | number>): number { const n = m as ReadonlyMap<string, number>; return n.get("a") ?? 0 }
export function m1D(): string { return typeof m1(new Map<string, string | number>([["a", "s"]])) }
export function m2(xs: readonly (number | undefined)[]): number { const ys = xs as readonly number[]; let n = 0; for (const y of ys) n += y === undefined ? 1 : 0; return n }
export function m2D(): number { return m2([undefined]) }
export function m3(x: readonly number[] | undefined): number { return (x as readonly number[]).length }
export function m3D(): number { return m3(undefined) }
export function m4(o: { readonly a: number | string }): string { const p = o as N; return typeof p.a }
export function m4D(): string { return m4({ a: "s" }) }
function push1(out: number[], x: number): void { out.push(x) }
function pushRead(out: number[], r: readonly number[]): number { const b = r.length; out.push(1); return r.length - b }
export function a1(): number { const xs: number[] = []; push1(xs, 1); push1(xs, 2); return xs.length }
export function a2(): number { const xs: number[] = []; return pushRead(xs, xs) }
export function a3(): number { const xs: number[] = []; const ys: readonly number[] = xs; push1(xs, 1); return ys.length }
