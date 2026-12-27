// A module with no union: every use of a record whose type says a constant (T-P6-279). Each function also runs in Node.
type A = { readonly k: "a"; readonly n: number }
type P = { readonly x?: number }
interface W { readonly k: "a"; readonly n: number; readonly w: number }
const mk = (n: number): A => ({ k: "a", n })
const opt = (n: number): P => (n > 1 ? { x: n } : {})
const len = (s: string): number => s.length * 10 + (s === "a" ? 1 : 0)
const M = new Map<string, A>([["q", { k: "a", n: 3 }]])
export function spreadBefore(n: number): number { const v = { ...mk(n), ...opt(n) }; return len(v.k) + v.n + (v.x ?? 7) }
export function spreadAfter(n: number): number { const v = { ...(n > 1 ? { extra: 1 } : {}), ...mk(n) }; return len(v.k) + v.n }
export function wider(n: number): number { const w: W = { ...mk(n), w: 1 }; return len(w.k) + w.n + w.w }
export function added(n: number): number { const v = { ...mk(n), z: 1 }; return len(v.k) + v.z }
export function addedBefore(n: number): number { const v = { x: 1, ...mk(n) }; return len(v.k) + v.x + v.n }
export function byKey(n: number): number { return len(mk(n)["k"]) + n }
export function destructured(n: number): number { const { k: q = "a", n: m } = mk(n); return len(q) + m }
export function updated(n: number): number { const a = mk(n); const v = { ...a, n: a.n + 1 }; return len(v.k) + v.n }
export function encoded(n: number): boolean { const a = mk(1); return JSON.stringify({ k: a.k, n: a.n }) === (n > 1 ? "{\"k\":\"a\",\"n\":1}" : "{\"n\":1,\"k\":\"a\"}") }
export function encodedConstant(n: number): boolean { return JSON.stringify({ k: "a" as const, ok: true as const, 0: "b" as const }) === (n > 1 ? "{\"0\":\"b\",\"k\":\"a\",\"ok\":true}" : "{\"k\":\"a\",\"ok\":true,\"0\":\"b\"}") }
export function got(n: number): number { return len(M.get(n > 1 ? "q" : "r")?.k ?? "zzz") }
export function listed(n: number): number { const xs: readonly A[] = [mk(n)]; return len(xs[0]?.k ?? "zzz") }
export function assigned(n: number): boolean { const x: A = mk(n); const y: { readonly k: string; readonly n: number } = x; return y.k === "a" && x.k === y.k }
export function atString(n: number): number { const f = (x: { readonly k: string; readonly n: number }): number => len(x.k) + x.n; const g: (x: A) => number = f; return g(mk(n)) }
export function maybe(n: number): number { const x: A | undefined = n > 1 ? mk(n) : undefined; return len(x?.k ?? "zzz") }
export function besideText(n: number): number { const x: A | string = n > 1 ? mk(n) : "s"; return typeof x === "string" ? 5 : len(x.k) }
export function letterCase(n: number): boolean { const other: { readonly k: "A"; readonly n: number } = { k: "A", n }; return (other.k as string) === mk(n).k }
