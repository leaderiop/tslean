// flows of (a: number, b?: number) => number into (a: number) => number
type From = (a: number, b?: number) => number
const log = (s: string): string => s
type To = (a: number) => number
const snk = (o: (a: number) => number): string => { const r = [5, 5].map(o); return String(r[1]) }
const id = <X>(x: X): X => x
function via<X extends ((a: number) => number)>(x: X): string { return snk(x) }
type W = { readonly k: "a"; readonly f: To } | { readonly k: "b" }
export function init(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const o: To = v; return snk(o) }
export function assign(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); let o: To = ((a: number): number => a); o = v; return snk(o) }
export function arg(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return snk(v) }
export function ret(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const g = (): To => v; return snk(g()) }
export function retvar(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const g0 = (): From => v; const g: () => To = g0; return snk(g()) }
export function contra(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const f: (x: From) => string = snk; return f(v) }
export function mapbare(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return [v].map(snk)[0] ?? "none" }
export function maparrow(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return [v].map((x) => snk(x))[0] ?? "none" }
export function elem(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l: readonly To[] = [v]; const x = l[0]; return x === undefined ? "none" : snk(x) }
export function elem2(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l: readonly (To)[] = [((a: number): number => a), v]; let r = ""; for (const x of l) r = snk(x); return r }
export function listvar(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l0: readonly (From)[] = [v]; const l: readonly (To)[] = l0; let r = ""; for (const x of l) r = snk(x); return r }
export function listcopy(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l0: readonly (From)[] = [v]; const l: readonly (To)[] = [...l0]; let r = ""; for (const x of l) r = snk(x); return r }
export function push(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l: (To)[] = []; l.push(v); let r = ""; for (const x of l) r = snk(x); return r }
export function field(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const h: { readonly f: To } = { f: v }; return snk(h.f) }
export function fieldvar(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const h0 = { f: v }; const h: { readonly f: To } = h0; return snk(h.f) }
export function fieldspread(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const h0 = { f: v }; const h: { readonly f: To; readonly g: number } = { ...h0, g: 1 }; return snk(h.f) }
export function destr(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const h0 = { f: v }; const { f }: { readonly f: To } = h0; return snk(f) }
export function mapval(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const m: ReadonlyMap<string, To> = new Map<string, To>([["k", v]]); const x = m.get("k"); return x === undefined ? "none" : snk(x) }
export function mapvar(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const m0: ReadonlyMap<string, From> = new Map<string, From>([["k", v]]); const m: ReadonlyMap<string, To> = m0; const x = m.get("k"); return x === undefined ? "none" : snk(x) }
export function cond(b: boolean): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return snk(b ? v : ((a: number): number => a)) }
export function condvar(b: boolean): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const o: To = b ? ((a: number): number => a) : v; return snk(o) }
export function nullish(b: boolean): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const u: (From) | undefined = b ? v : undefined; return snk(u ?? ((a: number): number => a)) }
export function generic(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return snk(id<To>(v)) }
export function generic2(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return snk(id(v)) }
export function constraint(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return via(v) }
export function dflt(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const d = (o: To = v): string => snk(o); return d() }
export function reduce(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return snk([1].reduce<To>((a) => a, v)) }
export function tuple(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const t: readonly [To, number] = [v, 1]; return snk(t[0]) }
export function dict(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const d: Readonly<Record<string, To>> = { k: v }; const x = d["k"]; return x === undefined ? "none" : snk(x) }
export function find(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l: readonly (To)[] = [v]; const x = l.find(() => true); return x === undefined ? "none" : snk(x) }
export function mapto(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return [1].map((): To => v).map((x) => snk(x))[0] ?? "none" }
export function filter(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); return [v].filter((): boolean => true).map((x) => snk(x))[0] ?? "none" }
export function rest(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const f = (...os: readonly (To)[]): string => { let r = ""; for (const x of os) r = snk(x); return r }; return f(v) }
export function variant(b: boolean): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const w: W = b ? { k: "a", f: v } : { k: "b" }; return w.k === "a" ? snk(w.f) : "b" }
export function optfield(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const h: { readonly f?: To } = { f: v }; const x = h.f; return x === undefined ? "none" : snk(x) }
export function sat(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const o = v satisfies To; return snk(o) }
const HELD0: From = (a: number, b?: number): number => a + (b ?? 0)
const HELD: To = HELD0
export function module(): string { return snk(HELD) }
export function nested(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const h: { readonly p: { readonly l: readonly (To)[] } } = { p: { l: [v] } }; let r = ""; for (const x of h.p.l) r = snk(x); return r }
export function flat(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); const l: readonly (To)[] = [0].flatMap(() => [v]); let r = ""; for (const x of l) r = snk(x); return r }
export function trycatch(b: boolean): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); let o: To = ((a: number): number => a); try { o = v } finally { if (b) log("") }; return snk(o) }
export function loopvar(): string { const v: From = (a: number, b?: number): number => a + (b ?? 0); let o: To = ((a: number): number => a); for (let i = 0; i < 2; i++) { if (i === 1) o = v } return snk(o) }
