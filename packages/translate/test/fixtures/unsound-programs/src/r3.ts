// no cast, no any: void, overloads, definite assignment, literal bivariance, optional key holding undefined
import { tick } from "./lib.ts"
export function v1(): boolean { const f: () => void = () => 5; const r = f(); return r === undefined }
export function v2(): string { const f: () => void = () => 5; const r = f(); return typeof r }
export function v3(f: () => void): boolean { const r = f(); return r === undefined }
export function v3D(): boolean { return v3(() => 5) }
export function v4(f: () => void): string { return typeof f() }
export function v4D(): string { return v4(() => 5) }
const five = (): number => 5
export function v5(): boolean { const f: () => void = five; return f() === undefined }
export function v6(): string { const f: () => void = five; return `${f()}` }
export function v7(): string { const f: () => void = five; return String(f()) }
export function v8(): number { const f: (x: number) => void = (x) => x; const ys = [1, 2].map(f); let n = 0; for (const y of ys) if (y === undefined) n++; return n }
export async function v9(f: () => void): Promise<boolean> { await tick(); return f() === undefined }
export async function v9D(): Promise<boolean> { return await v9(five) }
interface VO { f(): void }
export function v10(): boolean { const g: VO["f"] = five; return g() === undefined }
function ov(x: string): number
function ov(x: number): number
function ov(x: string | number): string | number { return x }
export function o1(): string { return typeof ov("s") }
export function o2(): number { const n: number = ov("s"); return n }
export function o3(): number { return ov(4) }
export function d1(): string { let x!: number; const f = (b: boolean): void => { if (b) x = 1 }; f(false); return typeof x }
export function d2(): string { let x!: number; return typeof x }
export function d3(b: boolean): number { let x!: number; if (b) x = 1; return x }
export function d3D(): number { return d3(false) }
interface A { readonly _tag: "A"; readonly v: number }
interface B { readonly _tag: "B"; readonly v: number }
const tagOf = (a: A): string => a._tag
const mk = (t: "A"): string => tagOf({ _tag: t, v: 1 })
interface GS { g(x: string): string }
export function b1(f: GS["g"]): string { return f("Q") }
export function b1D(): string { return b1(mk) }
export function b2(): string { const f: GS["g"] = mk; return f("Q") }
export function b3(): string { const f: GS["g"] = (t: "A") => tagOf({ _tag: t, v: 1 }); return f("Q") }
export function b4(): string { const f: GS["g"] = (t: "A"): string => t; return f("Q") }
const isTagA = (t: string): t is "A" => t.length === 1
export function b5(t: string): string { if (isTagA(t)) { const a: A = { _tag: t, v: 1 }; return tagOf(a) } return "no" }
export function b5D(): string { return b5("Q") }
export function b6(t: string): string { if (isTagA(t)) { const a: A | B = { _tag: t, v: 1 }; return a._tag } return "no" }
export function b6D(): string { return b6("Q") }
function asA(t: string): asserts t is "A" {}
export function b7(t: string): string { asA(t); const a: A = { _tag: t, v: 1 }; return tagOf(a) }
export function b7D(): string { return b7("Q") }
export function b8(t: string): string { asA(t); return ({ _tag: t, v: 1 } satisfies A)._tag }
export function b8D(): string { return b8("Q") }
interface GN { g(x: string | number): string }
export function b9(): string { const f: GN["g"] = (x: number): string => typeof x; return f("s") }
interface GT { g(b: boolean): boolean }
type Ok = { readonly ok: true; readonly v: number }
const okOf = (r: Ok): boolean => r.ok
export function b10(): boolean { const f: GT["g"] = (b: true) => okOf({ ok: b, v: 1 }); return f(false) }
type OU = { readonly a?: number | undefined }
export function k1(o: OU): number { const r = { a: 5, ...o }; return r.a === undefined ? -1 : r.a }
export function k1D(): number { return k1({ a: undefined }) }
export function k2(): number { const o: OU = { a: undefined }; const r = { a: 5, ...o }; return r.a ?? -1 }
export function k3(): number { const o: OU = { a: undefined }; return Object.keys(o).length }
export function k4(): boolean { const o: OU = { a: undefined }; return Object.hasOwn(o, "a") }
export function k5(): number { const o: { a: number | undefined } = { a: undefined }; const p: OU = o; const r = { a: 5, ...p }; return r.a ?? -1 }
export function k6(o: OU): number { const { a = 7 } = o; return a }
export function k6D(): number { return k6({ a: undefined }) }
type W = { readonly w?: number }
export function k7(p: W): number { const r = { w: 5, ...p }; return r.w }
export function k7D(): number { const q = { w: undefined, z: 1 }; const m: { readonly z: number } = q; const p: W & { readonly z: number } = m; return k7(p) }
export function q1(t: string): string { const a: A = { _tag: t as "A", v: 1 }; return a._tag }
export function q1D(): string { return q1("Q") }
export function q2(t: string): string { const k = t as "A"; const a: A = { _tag: k, v: 1 }; return tagOf(a) }
export function q2D(): string { return q2("Q") }
export function q3(t: string): string { const a: A | B = { _tag: t as "A", v: 1 }; return a._tag }
export function q3D(): string { return q3("Q") }
export function q4(a: A, t: string): string { const b: A = { ...a, _tag: t as "A" }; return b._tag }
export function q4D(): string { return q4({ _tag: "A", v: 1 }, "Q") }
interface GA { g(x: string): A | B }
export function q6(): string { const f: GA["g"] = (t: "A") => ({ _tag: t, v: 1 }); return f("Q")._tag }
