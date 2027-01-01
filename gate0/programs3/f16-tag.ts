// flows of Tg into Un
interface Tg { readonly t: "A"; readonly v: number }
type Un = { readonly t: "A"; readonly v: number } | { readonly t: "B" }
interface Mk { go(t: string): Tg }
const of = (t: "A"): Tg => ({ t, v: 1 })
const mk = (t: string): Tg => { const m: Mk = { go: of }; const g = m.go; return g(t) }
type From = Tg
const log = (s: string): string => s
type To = Un
const snk = (o: Un): string => { return o.t }
const id = <X>(x: X): X => x
function via<X extends Un>(x: X): string { return snk(x) }
type W = { readonly k: "a"; readonly f: To } | { readonly k: "b" }
export function init(): string { const v: From = mk("Q"); const o: To = v; return snk(o) }
export function assign(): string { const v: From = mk("Q"); let o: To = { t: "B" }; o = v; return snk(o) }
export function arg(): string { const v: From = mk("Q"); return snk(v) }
export function ret(): string { const v: From = mk("Q"); const g = (): To => v; return snk(g()) }
export function retvar(): string { const v: From = mk("Q"); const g0 = (): From => v; const g: () => To = g0; return snk(g()) }
export function contra(): string { const v: From = mk("Q"); const f: (x: From) => string = snk; return f(v) }
export function mapbare(): string { const v: From = mk("Q"); return [v].map(snk)[0] ?? "none" }
export function maparrow(): string { const v: From = mk("Q"); return [v].map((x) => snk(x))[0] ?? "none" }
export function elem(): string { const v: From = mk("Q"); const l: readonly To[] = [v]; const x = l[0]; return x === undefined ? "none" : snk(x) }
export function elem2(): string { const v: From = mk("Q"); const l: readonly (To)[] = [{ t: "B" }, v]; let r = ""; for (const x of l) r = snk(x); return r }
export function listvar(): string { const v: From = mk("Q"); const l0: readonly (From)[] = [v]; const l: readonly (To)[] = l0; let r = ""; for (const x of l) r = snk(x); return r }
export function listcopy(): string { const v: From = mk("Q"); const l0: readonly (From)[] = [v]; const l: readonly (To)[] = [...l0]; let r = ""; for (const x of l) r = snk(x); return r }
export function push(): string { const v: From = mk("Q"); const l: (To)[] = []; l.push(v); let r = ""; for (const x of l) r = snk(x); return r }
export function field(): string { const v: From = mk("Q"); const h: { readonly f: To } = { f: v }; return snk(h.f) }
export function fieldvar(): string { const v: From = mk("Q"); const h0 = { f: v }; const h: { readonly f: To } = h0; return snk(h.f) }
export function fieldspread(): string { const v: From = mk("Q"); const h0 = { f: v }; const h: { readonly f: To; readonly g: number } = { ...h0, g: 1 }; return snk(h.f) }
export function destr(): string { const v: From = mk("Q"); const h0 = { f: v }; const { f }: { readonly f: To } = h0; return snk(f) }
export function mapval(): string { const v: From = mk("Q"); const m: ReadonlyMap<string, To> = new Map<string, To>([["k", v]]); const x = m.get("k"); return x === undefined ? "none" : snk(x) }
export function mapvar(): string { const v: From = mk("Q"); const m0: ReadonlyMap<string, From> = new Map<string, From>([["k", v]]); const m: ReadonlyMap<string, To> = m0; const x = m.get("k"); return x === undefined ? "none" : snk(x) }
export function cond(b: boolean): string { const v: From = mk("Q"); return snk(b ? v : { t: "B" }) }
export function condvar(b: boolean): string { const v: From = mk("Q"); const o: To = b ? { t: "B" } : v; return snk(o) }
export function nullish(b: boolean): string { const v: From = mk("Q"); const u: (From) | undefined = b ? v : undefined; return snk(u ?? { t: "B" }) }
export function generic(): string { const v: From = mk("Q"); return snk(id<To>(v)) }
export function generic2(): string { const v: From = mk("Q"); return snk(id(v)) }
export function constraint(): string { const v: From = mk("Q"); return via(v) }
export function dflt(): string { const v: From = mk("Q"); const d = (o: To = v): string => snk(o); return d() }
export function reduce(): string { const v: From = mk("Q"); return snk([1].reduce<To>((a) => a, v)) }
export function tuple(): string { const v: From = mk("Q"); const t: readonly [To, number] = [v, 1]; return snk(t[0]) }
export function dict(): string { const v: From = mk("Q"); const d: Readonly<Record<string, To>> = { k: v }; const x = d["k"]; return x === undefined ? "none" : snk(x) }
export function find(): string { const v: From = mk("Q"); const l: readonly (To)[] = [v]; const x = l.find(() => true); return x === undefined ? "none" : snk(x) }
export function mapto(): string { const v: From = mk("Q"); return [1].map((): To => v).map((x) => snk(x))[0] ?? "none" }
export function filter(): string { const v: From = mk("Q"); return [v].filter((): boolean => true).map((x) => snk(x))[0] ?? "none" }
export function rest(): string { const v: From = mk("Q"); const f = (...os: readonly (To)[]): string => { let r = ""; for (const x of os) r = snk(x); return r }; return f(v) }
export function variant(b: boolean): string { const v: From = mk("Q"); const w: W = b ? { k: "a", f: v } : { k: "b" }; return w.k === "a" ? snk(w.f) : "b" }
export function optfield(): string { const v: From = mk("Q"); const h: { readonly f?: To } = { f: v }; const x = h.f; return x === undefined ? "none" : snk(x) }
export function sat(): string { const v: From = mk("Q"); const o = v satisfies To; return snk(o) }
const HELD0: From = mk("Q")
const HELD: To = HELD0
export function module(): string { return snk(HELD) }
export function nested(): string { const v: From = mk("Q"); const h: { readonly p: { readonly l: readonly (To)[] } } = { p: { l: [v] } }; let r = ""; for (const x of h.p.l) r = snk(x); return r }
export function flat(): string { const v: From = mk("Q"); const l: readonly (To)[] = [0].flatMap(() => [v]); let r = ""; for (const x of l) r = snk(x); return r }
export function trycatch(b: boolean): string { const v: From = mk("Q"); let o: To = { t: "B" }; try { o = v } finally { if (b) log("") }; return snk(o) }
export function loopvar(): string { const v: From = mk("Q"); let o: To = { t: "B" }; for (let i = 0; i < 2; i++) { if (i === 1) o = v } return snk(o) }
