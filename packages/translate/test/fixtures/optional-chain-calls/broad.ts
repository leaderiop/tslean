// T-BLT-31: the T-BLT-12 reviewer's Node-vs-Lean probes, now on the calls the front selects a form for on the payload
// of the option receiver (`libCall`s with rows, not opaque externals), plus the chain-versus-member result rows.

export type A = { a: number[] }
export type OA = { a: (number | undefined)[] }
export type S = { s: string }
export type M = { m: Map<string, number | undefined> }
export type A3 = { a?: { b?: { c: number[] } } }
export type AS = { a: { b?: { c: string } } }

export function argFault(o: A | undefined, x: number): number | undefined { return o?.a.indexOf(x + 0.5) }
export function argIdx(o: A | undefined, ys: number[], n: number): number | undefined { return o?.a.indexOf(ys[n]!) }
export function three(o: A3 | undefined, x: number): boolean | undefined { return o?.a?.b?.c.includes(x) }
export function mixed(o: AS | undefined): string | undefined { return o?.a.b?.c.toUpperCase() }
export function nullRecv(o: A | null, x: number): boolean | undefined { return o?.a.includes(x) }
export function capture(o: A | undefined, k: number): number[] | undefined { return o?.a.map((x) => x + k) }
export function cbFault(o: A | undefined): number[] | undefined { return o?.a.map((x) => x + 0.5) }
export function eachUnit(o: A | undefined, k: number): void { o?.a.forEach((x) => { x + k }) }
export function eachVal(o: A | undefined): void | undefined { return o?.a.forEach((x) => x + 1) }
export function lookupOpt(o: M | undefined, k: string): number | undefined { return o?.m.get(k) }
export function findNonPred(o: OA | undefined): number | undefined { return o?.a.find((x) => x !== undefined && x > 3) }
export function coalesce(o: A | undefined, x: number): number { return o?.a.indexOf(x) ?? -1 }
export function cond(o: A | undefined, x: number): string { if (o?.a.includes(x)) return "yes"; return "no" }
export function tern(o: A | undefined, c: boolean, x: number): number | undefined { return c ? o?.a.indexOf(x + 0.5) : 0 }
export function andShort(o: A | undefined, c: boolean, x: number): boolean { return c && (o?.a.includes(x + 0.5) ?? false) }
export function orShort(o: A | undefined, c: boolean, x: number): boolean { return c || (o?.a.includes(x + 0.5) ?? false) }
export function inLambda(os: (A | undefined)[], x: number): (number | undefined)[] { return os.map((o) => o?.a.indexOf(x)) }
export function inLambdaFault(os: (A | undefined)[], x: number): (number | undefined)[] { return os.map((o) => o?.a.indexOf(x + 0.5)) }
export function viaIdx(os: A[], i: number): boolean | undefined { return os[i]?.a.includes(1) }
export function getO(o: A | undefined): A | undefined { return o }
export function viaFn(o: A | undefined, x: number): boolean | undefined { return getO(o)?.a.includes(x) }
export function stmt(o: A | undefined, x: number): number { const r = o?.a.indexOf(x); if (r === undefined) return -2; return r }
export function chain2(o: A | undefined): number | undefined { return o?.a.map((x) => x + 1).indexOf(3) }
export function bang(o: A | undefined, x: number): number { return o?.a.indexOf(x)! }
export function two(o: A | undefined, p: A | undefined, x: number, y: number): boolean | undefined { const r = o?.a.includes(x); const s = p?.a.includes(y + 0.5); return r && s }
export function nestedArg(o: A | undefined, p: A | undefined, x: number): number | undefined { return o?.a.indexOf(p?.a.indexOf(x + 0.5) ?? 0) }
export function lenOf(o: S | undefined, n: number): number | undefined { return o?.s.repeat(n).length }
export function collide(o: A | undefined, v_1: number, res_2: number, chain_1: number): number | undefined { return o?.a.indexOf(v_1 + res_2 + chain_1) }
export function loopy(os: (A | undefined)[], x: number): number { let n = 0; for (const o of os) { if (o?.a.includes(x)) n = n + 1 } return n }
export function strs(o: S | undefined): string | undefined { return o?.s.toUpperCase().toLowerCase() }
// the chain-versus-member result
export function reduceOpt(o: A | undefined): number | undefined { return o?.a.reduce<number | undefined>((acc, x) => (acc === undefined ? x : acc + x), undefined) }
export function reduceNum(o: A | undefined): number | undefined { return o?.a.reduce((acc, x) => acc + x, 0) }
export function findOpt(o: OA | undefined): number | undefined { return o?.a.find((x) => x === undefined) }
// the direct optional-call spellings
export function viaMember(o: { a?: number[] }, x: number): boolean | undefined { return o.a?.includes(x) }
export function viaParam(xs: number[] | undefined, k: number): number[] | undefined { return xs?.map((x) => x + k) }
export function setHas(o: { st: Set<string> } | undefined, k: string): boolean | undefined { return o?.st.has(k) }
export function splitIt(o: S | undefined): string[] | undefined { return o?.s.split(",") }
