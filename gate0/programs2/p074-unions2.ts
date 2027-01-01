type S = { readonly kind: "circle"; readonly r: number } | { readonly kind: "box"; readonly w: number; readonly h?: number } | { readonly kind: "none" }
type R = { readonly ok: true; readonly v: number } | { readonly ok: false; readonly e: string }
export function area(s: S): number { switch (s.kind) { case "circle": return s.r * s.r * 3; case "box": return s.w * (s.h ?? s.w); case "none": return 0 } }
export function swDef(s: S): string { switch (s.kind) { case "circle": return "c"; default: return s.kind } }
export function hasH(s: S): boolean { return s.kind === "box" && s.h !== undefined }
export function res(n: number): R { return n < 0 ? { ok: false, e: "neg" } : { ok: true, v: n } }
export function un(r: R): string { return r.ok ? `${r.v}` : r.e }
export function both(a: number, b: number): string { const x = res(a); if (!x.ok) return x.e + "1"; const y = res(b); if (!y.ok) return y.e + "2"; return `${x.v + y.v}` }
export function kinds(ss: readonly S[]): string { return ss.map((s) => s.kind).join() }
export function onlyBoxes(ss: readonly S[]): number { let n = 0; for (const s of ss) { if (s.kind !== "box") continue; n += s.w } return n }
export function swap(r: R): R { return r.ok ? { ok: false, e: `${r.v}` } : { ok: true, v: r.e.length } }
export function upd(s: S): S { return s.kind === "box" ? { ...s, w: s.w + 1 } : s }
export function same(a: S, b: S): boolean { return a.kind === b.kind }
export function opt(r: R | undefined): string { return r?.ok === true ? "yes" : r === undefined ? "none" : "no" }
export function strs(x: string | number | boolean): string { if (typeof x === "string") return `s${x}`; if (typeof x === "number") return `n${x}`; return x ? "T" : "F" }
export function falsy(x: string | number | undefined): string { if (!x) return "falsy"; return typeof x }
export function or0(x: number | undefined): number { return x || 7 }
export function nn0(x: number | undefined): number { return x ?? 7 }
