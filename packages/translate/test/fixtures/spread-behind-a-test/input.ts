// T-P6-790: `...(a && b)` in an object literal is `...(a ? b : {})`: in each position, for each falsy value of `a`, and with what fails first.
interface A { readonly n: number; readonly s?: string }
interface S { readonly s?: string }
type V = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly n: number }
const a = (k: number): A => (k === 0 ? { n: 1 } : { n: k, s: `s${k}` })
const yes = (k: number, tag: string): boolean => { if (k === 0) throw new Error(tag); return k > 1 }
const text = (k: number, tag: string): string => { if (k === 2) throw new Error(tag); return `t${k}` }
const show = (r: { readonly n: number; readonly s?: string | undefined }): string => `${r.n}/${r.s ?? "-"}`
// orders
export const first = (k: number): string => { const o = { ...(k > 1 && { s: "t" }), n: k }; return show(o) }
export const last = (k: number): string => { const o = { n: k, ...(k > 1 && { s: "t" }) }; return show(o) }
export const between = (k: number): string => { const o = { n: k, ...(k > 1 && { s: "t" }), z: 1 }; return `${show(o)}/${o.z}` }
export const over = (k: number): string => { const o = { n: k, s: "d", ...(k > 1 && { s: "t" }) }; return show(o) }
export const under = (k: number): string => { const o = { ...(k > 1 && { s: "t", n: 100 }), n: k }; return show(o) }
export const alone = (k: number): string => { const o: S = { ...(k > 1 && { s: "t" }) }; return o.s ?? "-" }
export const twice = (k: number): string => { const o = { n: k, ...(k > 0 && { s: "x" }), ...(k > 1 && { s: "y" }) }; return show(o) }
export const nested = (k: number): string => { const o = { ...{ ...(k > 1 && { s: "t" }), n: 5 }, n: k }; return show(o) }
export const chain = (k: number): string => { const o = { ...(k > 0 && k > 1 && { s: "t" }), n: k }; return show(o) }
export const right = (k: number): string => { const o = { ...(k > 0 && (k > 1 && { s: "t" })), n: k }; return show(o) }
export const inCond = (k: number): string => { const o = { n: k, ...(k > 2 ? { s: "3" } : k > 1 && { s: "2" }) }; return show(o) }
export const condIn = (k: number): string => { const o = { n: k, ...(k > 0 && (k > 1 ? { s: "2" } : { s: "1" })) }; return show(o) }
export const call = (k: number): string => { const o = { n: 7, ...(k > 1 && a(k)) }; return show(o) }
export const callFirst = (k: number): string => { const o = { ...(k > 1 && a(k)), n: 7 }; return show(o) }
export const typed = (k: number): string => { const o: A = { ...(k > 1 && { s: "t" }), n: k }; return show(o) }
export const typedLast = (k: number): string => { const o: A = { n: k, ...(k > 1 && { s: "t" }) }; return show(o) }
// falsy conditions
export const zero = (k: number): string => { const o = { ...(k && { s: "q" }), n: k }; return show(o) }
export const zeroLast = (k: number): string => { const o = { n: k, ...(k && { s: "q" }) }; return show(o) }
export const nan = (k: number): string => { const o = { n: k, ...((k === 1 ? NaN : k) && { s: "q" }) }; return show(o) }
export const empty = (k: number): string => { const t = k > 1 ? "x" : ""; const o = { n: k, ...(t && { s: t }) }; return show(o) }
export const emptyFirst = (k: number): string => { const t = k > 1 ? "x" : ""; const o = { ...(t && { s: t }), n: k }; return show(o) }
export const undef = (k: number): string => { const t = a(k).s; const o = { n: k, ...(t && { s: t }) }; return show(o) }
export const undefFirst = (k: number): string => { const t = a(k).s; const o = { ...(t && { s: t }), n: k }; return show(o) }
export const undefTest = (k: number): string => { const t = a(k).s; const o = { n: k, ...(t !== undefined && { s: t }) }; return show(o) }
export const nul = (k: number): string => { const t: string | null = k === 0 ? null : k === 1 ? "" : "n"; const o = { n: k, ...(t && { s: t }) }; return show(o) }
export const recNil = (k: number): string => { const q: A | undefined = k === 0 ? undefined : a(k); const o = { n: 9, ...(q && { s: `q${q.n}` }) }; return show(o) }
export const listTest = (k: number): string => { const xs: readonly number[] = []; const o = { n: k, ...(xs && { s: "always" }) }; return show(o) }
export const optField = (k: number): string => { const h: { readonly q?: A } = k === 0 ? {} : { q: a(k) }; const o = { n: 9, ...(h.q && { s: `q${h.q.n}` }) }; return show(o) }
// evaluation
export const testThrows = (k: number): string => show({ s: text(k + 2, "first"), ...(yes(k, "second") && { n: 1 }), n: k })
export const order = (k: number): string => show({ n: 1, ...(yes(k, "test") && { s: text(k, "side") }) })
export const orderLate = (k: number): string => show({ ...(yes(k, "test") && { s: "x" }), n: yes(k, "late") ? 1 : 2 })
export const notRun = (k: number): string => show({ n: k, ...(k > 5 && { s: text(2, "never") }) })
// a tag, and a copy
export const tag = (k: number): string => { const v: V = { n: k, k: "a", ...(k > 1 && { k: "b" }) }; return v.k }
export const loop = (k: number): string => { let acc: A = { n: 0 }; for (const i of [1, 2, 3]) acc = { ...acc, n: acc.n + i, ...(i === k && { s: `i${i}` }) }; return show(acc) }
const f = (c: boolean, r: S): string => show({ ...(c && { ...r }), n: 3 })
const text2 = (v: string, c: boolean): { readonly v: string; readonly w?: string } => ({ v, ...(c && { w: v }) })
export const returned = (k: number): string => { const r = text2(`${k}`, k > 1); return `${r.v}/${r.w ?? "-"}` }
export const params = (k: number): string => f(k > 1, { s: `p${k}` })
export const alwaysFirst = (k: number): string => { const xs: readonly number[] = [k]; const o = { ...(xs && { s: "always" }), n: k }; return show(o) }
export const alwaysThen = (k: number): string => { const xs: readonly number[] = [k]; const o = { n: k, ...(xs && k > 1 && { s: "t" }) }; return show(o) }
export const always2 = (k: number): string => { const c = true; const o = { ...(c && { s: "t" }), n: k }; return show(o) }
export const lit = (k: number): string => { const c: "" | "x" = k > 1 ? "x" : ""; const o = { ...(c && { s: "t" }), n: k }; return show(o) }
export const litT = (k: number): string => { const c: "y" | "x" = k > 1 ? "x" : "y"; const o = { ...(c && { s: "t" }), n: k }; return show(o) }
export const list = (k: number): string => { const o: { readonly n: number; readonly xs?: readonly number[] } = { n: k, ...(k > 1 && { xs: [] }) }; return o.xs === undefined ? "-" : `${o.xs.length}` }
export const uni = (k: number): string => { const v: V = { n: k, ...(k > 1 ? { k: "a" } : { k: "b" }), ...(k > 5 && { n: 3 }) }; return v.k }

// The value of a type parameter is never falsy where each instance is an object.
interface JM { readonly j?: string; readonly m?: number }
function gen<T>(t: T, k: number): JM { return { j: "j", ...(t && { m: k }) } }
export const genRecord = (k: number): number => gen<S>({ s: "x" }, k).m ?? -1
export const genList = (k: number): number => gen<readonly number[]>([], k).m ?? -1
export const genWritten = (k: number): number => gen<"a" | "b">(k > 1 ? "a" : "b", k).m ?? -1
// The way out where `t` can be falsy: the literal leaves the key out by its type.
function wayOut<T>(t: T, k: number): JM { return { j: "j", ...(t ? { m: k } : {}) } }
export const wayOutBoolean = (k: number): number => wayOut<boolean>(k > 1, k).m ?? -1
export const wayOutText = (k: number): number => wayOut<false | string>(k > 2 ? "t" : k > 1 ? "" : false, k).m ?? -1
