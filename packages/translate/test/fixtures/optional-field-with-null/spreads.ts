/* The spreads and conversions between a field that admits `null` and its neighbours. */
import type { Full, P, Slim, Wide } from "./input.ts"
const show = (p: { readonly precision?: number | null }): string => (p.precision === undefined ? "absent" : p.precision === null ? "null" : p.precision === 5 ? "five" : "zero")
const slot = (k: number): number | null => (k === 1 ? null : k === 2 ? 5 : 0)
export const both = (k: number): string => { const p: P = k === 0 ? {} : { precision: slot(k) }; const w: Wide = { ...p, more: "x" }; return show(w) }
export const over = (k: number): string => { const p: P = { precision: 5 }; const q: P = k === 0 ? {} : { precision: slot(k) }; const r: P = { ...p, ...q }; return show(r) }
export const under = (k: number): string => { const q: P = k === 0 ? {} : { precision: slot(k) }; const r: P = { precision: 5, ...q }; return show(r) }
export const three = (k: number): string => { const a: P = k === 0 ? {} : { precision: slot(k) }; const b: P = k > 1 ? { precision: null } : {}; const c: P = {}; const r: P = { ...a, ...b, ...c }; return show(r) }
export const filled = (k: number): string => { const q: P = k === 0 ? {} : { precision: slot(k) }; const r: Full = { precision: 5, ...q }; return r.precision === null ? "null" : r.precision === 5 ? "five" : "zero" }
export const slim = (k: number): string => { const s: Slim = k < 2 ? {} : { precision: k === 2 ? 5 : 0 }; const p: P = { ...s }; return show(p) }
export const slimOver = (k: number): string => { const s: Slim = k < 2 ? {} : { precision: k === 2 ? 5 : 0 }; const p: P = { precision: null, ...s }; return show(p) }
export const slimAs = (k: number): string => { const s: Slim = k < 2 ? {} : { precision: k === 2 ? 5 : 0 }; const p: P = s; return show(p) }
export const full = (k: number): string => { const f: Full = { precision: slot(k) }; const p: P = { ...f }; return show(p) }
export const fullAs = (k: number): string => { const f: Full = { precision: slot(k) }; const p: P = f; return show(p) }
export const missing = (k: number): string => { const m: { readonly more: string } = { more: k === 0 ? "a" : "b" }; const w: Wide = { ...m }; return show(w) }
type Named = number | null
interface HasNamed { readonly n?: Named }
export const named = (k: number): string => { const h: HasNamed = k === 0 ? {} : { n: slot(k) }; return h.n === undefined ? "absent" : h.n === null ? "null" : "value" }
interface Chain { readonly v: number; readonly next?: Chain | null }
export const recursive = (k: number): number => { const c: Chain = k === 0 ? { v: 1 } : k === 1 ? { v: 1, next: null } : { v: 1, next: { v: k, next: null } }; return c.next === undefined ? -2 : c.next === null ? -1 : c.next.v }
type Shape = { readonly k: "x"; readonly p?: string | null } | { readonly k: "y" }
export const variant = (k: number): string => { const s: Shape = k === 0 ? { k: "x" } : k === 1 ? { k: "x", p: null } : k === 2 ? { k: "x", p: "here" } : { k: "y" }; return s.k === "y" ? "other" : s.p == null ? (s.p === null ? "null" : "absent") : s.p }
export const literalDefault = (k: number): string => { const x = slot(k); const { v = 5 } = { v: x }; return v === null ? "null" : v === 5 ? "five" : "zero" }
export const nullLabel = (k: number): number => { const word: "a" | "b" | null = k === 0 ? null : k === 1 ? "a" : "b"; const held: { readonly word: "a" | "b" | null } = { word }; switch (held.word) { case "a": return 1; case null: return 2; default: return 3 } }
export const many = (k: number): string => { const p0: P = k === 2 && true ? { precision: 5 } : {}; const p1: P = k === 1 && true ? { precision: null } : {}; const p2: P = k === 2 && true ? { precision: 5 } : {}; const p3: P = k === 1 && true ? { precision: null } : {}; const p4: P = k === 2 && true ? { precision: 5 } : {}; const p5: P = k === 1 && true ? { precision: null } : {}; const p6: P = k === 2 && false ? { precision: 5 } : {}; const p7: P = k === 1 && false ? { precision: null } : {}; const p8: P = k === 2 && false ? { precision: 5 } : {}; const r: P = { ...p0, ...p1, ...p2, ...p3, ...p4, ...p5, ...p6, ...p7, ...p8 }; return show(r) }
export const manyOver = (k: number): string => { const p0: P = k === 2 && true ? { precision: 5 } : {}; const p1: P = k === 1 && true ? { precision: null } : {}; const p2: P = k === 2 && true ? { precision: 5 } : {}; const p3: P = k === 1 && true ? { precision: null } : {}; const p4: P = k === 2 && true ? { precision: 5 } : {}; const p5: P = k === 1 && true ? { precision: null } : {}; const p6: P = k === 2 && false ? { precision: 5 } : {}; const p7: P = k === 1 && false ? { precision: null } : {}; const p8: P = k === 2 && false ? { precision: 5 } : {}; const r: P = { precision: 0, ...p0, ...p1, ...p2, ...p3, ...p4, ...p5, ...p6, ...p7, ...p8 }; return show(r) }
export const fourWays = (k: number): string => { const r: P = { ...(k === 1 ? { precision: null } : {}), ...(k === 2 ? { precision: 5 } : {}), ...(k === 3 ? { precision: 0 } : {}), ...(k === 9 ? { local: true } : {}) }; return show(r) }
export const fourSpreads = (k: number): string => { const n: P = { precision: null }; const f: P = { precision: 5 }; const e: P = {}; const r: P = { ...(k === 1 ? n : e), ...(k === 2 ? f : e), ...(k === 3 ? { precision: 0 } : {}), ...(k === 9 ? { local: true } : {}) }; return show(r) }
interface Listed { readonly precision?: number | null; readonly list?: readonly string[] }
export const landedOver = (k: number): string => { const n: P = k === 1 ? { precision: null } : {}; const f: P = k === 2 ? { precision: 5 } : {}; const e: P = {}; const r: Listed = { precision: 0, list: [], ...n, ...f, ...e, ...e, ...e, ...e, ...e, ...e, ...e }; return show(r) }
