// declared fields that Node stores elsewhere: no caller, the program makes each value itself
interface M { readonly message: string }
interface N { readonly name: string }
interface S { readonly size: number }
interface L { readonly length: number }
interface R { readonly source: string }
interface D { readonly message: string; readonly extra?: number }
class Own extends Error { readonly code: number; constructor(m: string, c: number) { super(m); this.code = c } }
class Base { readonly a: number; constructor(a: number) { this.a = a } get b(): number { return 2 } sum(): number { return this.a } }
const spreadM = (o: M): D => ({ ...o, extra: 1 })
const spreadN = (o: N): { readonly name: string; readonly x: number } => ({ ...o, x: 1 })
export function e1(): string { return spreadM(new Error("m")).message }
export function e2(): string { return spreadN(new Error("m")).name }
export function e3(): string { const e = new Own("m", 3); const o: { readonly message: string; readonly code: number } = e; const c = { ...o }; return c.message }
export function e4(): string { const o: M = new Error("m"); const c = { ...o }; return c.message }
export function e5(): string { const o: M = new Error("m"); return JSON.stringify(o) }
export function e6(): string { const { message, ...rest } = new Own("m", 3); return Object.keys(rest).join() }
export function e7(): string { try { throw new Error("m") } catch (e) { if (e instanceof Error) { const o: M = e; return { ...o }.message } return "no" } }
export function s1(): number { const o: S = new Map([["a", 1]]); return { ...o }.size }
export function l1(): number { const o: L = [1, 2]; return { ...o }.length }
export function l2(): number { const o: L = "ab"; return { ...o }.length }
export function l3(): number { const o: L = (a: number): number => a; return { ...o }.length }
export function n1(): string { const f = (a: number): number => a; const o: N = f; return { ...o }.name }
export function r1(): string { const o: R = /a/; return { ...o }.source }
export function c1(): number { const b = new Base(1); const o: { readonly a: number } = b; return { ...o }.a }
export function c2(): number { const b = new Base(1); const c = { ...b }; return c.a }
export function c3(): number { const o: { readonly b: number } = new Base(1); return { ...o }.b }
export function m1(): string { const e: M = new Error("m"); return e.message }
export function isE(o: M): boolean { return o instanceof Error }
