import { setWide, tick } from "./lib.ts"
function setTo<T extends { v: string | number }>(o: T): T { o.v = "s"; return o }
function repl<T extends { readonly v: string | number }>(o: T): T { return { ...o, v: "s" } }
export function h19a(): string { const q: { v: number } = { v: 1 }; return typeof setTo(q).v }
export function h19a2(): number { const q: { v: number } = { v: 1 }; return setTo(q).v }
export function h19p(q: { v: number }): number { return setTo(q).v }
export function h19pD(): number { return h19p({ v: 1 }) }
export function h19m(): string { const q: { v: number } = { v: 1 }; return typeof setWide(q).v }
export function h19r(): string { const q: { readonly v: number } = { v: 1 }; return typeof repl(q).v }
export function h19r2(q: { readonly v: number }): number { return repl(q).v }
export function h19r2D(): number { return h19r2({ v: 1 }) }
function lit<T extends string>(x: T): T { return "z" as T }
export function h19l(): boolean { const r: "a" = lit("a"); return r === "a" }
export function h19l2(): string { return lit<"a">("a") }
export async function h19w(): Promise<string> { const q: { v: number } = { v: 1 }; await tick(); return typeof setTo(q).v }
