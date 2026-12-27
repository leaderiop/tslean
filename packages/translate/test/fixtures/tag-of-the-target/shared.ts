// One member of two unions: after a test, a call, a spread, in the other union, in a field, a list and an option.
type S = { readonly ok: true; readonly v: number }
type F = { readonly ok: false; readonly e: string; readonly kind: "io" }
type G = { readonly kind: "net"; readonly n: number }
export function s(n: number): S { return { ok: true, v: n } }
export function e(n: number): F { return { ok: false, e: String(n), kind: "io" } }
export function r(n: number): S | F { return n > 1 ? s(n) : e(n) }
export function q(n: number): F | G { return n > 1 ? e(n) : { kind: "net", n } }
function len(f: F): number { return f.e.length + f.kind.length + (f.ok ? 10 : 20) }
export function test1(n: number): number { const v = r(n); return v.ok ? v.v : v.e.length + v.kind.length }
export function test2(n: number): number { const v = q(n); return v.kind === "io" ? v.e.length + (v.ok ? 1 : 0) : v.n }
export function call1(n: number): number { const v = r(n); return v.ok ? v.v : len(v) }
export function call2(n: number): number { const v = q(n); return v.kind === "io" ? len(v) : v.n }
export function spread1(n: number): number { const v = r(n); if (v.ok) return 0; const w: F = { ...v, e: "abc" }; return len(w) }
export function spread2(n: number): number { const v = q(n); if (v.kind !== "io") return 0; const w: F = { ...v, e: "abc" }; return len(w) }
export function cross1(n: number): number { const v = r(n); if (v.ok) return 0; const w = take(v); return w.kind === "io" ? w.e.length : w.n }
export function cross2(n: number): number { const v = q(n); if (v.kind !== "io") return 0; const w = give(v); return w.ok ? w.v : w.e.length }
export function back1(n: number): S | F { const v = r(n); return v.ok ? v : v }
export function back2(n: number): F | G { const v = q(n); return v.kind === "io" ? v : v }
export function list1(n: number): number { return [r(n), r(n + 1)].filter((v) => !v.ok).length }
export function field1(n: number): number { const b = { r: r(n) }; return b.r.ok ? b.r.v : len(b.r) }
export function opt1(n: number): number { const v: S | F | undefined = n > 5 ? undefined : r(n); return v === undefined ? 9 : v.ok ? v.v : len(v) }
function take(v: F | G): F | G { return v }
function give(v: S | F): S | F { return v }
