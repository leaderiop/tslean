// literals that TypeScript gives one type, with their keys in another order or not all there
interface PQ { readonly p: number; readonly q: number }
export function list(): string { return JSON.stringify([{ p: 1, q: 2 }, { q: 2, p: 1 }]) }
export function listF(): string { return JSON.stringify({ l: [{ p: 1, q: 2 }, { q: 2, p: 1 }] }) }
export function cond(b: boolean): string { return JSON.stringify(b ? { p: 1, q: 2 } : { q: 2, p: 1 }) }
export function condF(b: boolean): string { return JSON.stringify({ x: b ? { p: 1, q: 2 } : { q: 2, p: 1 } }) }
const two = (b: boolean) => { if (b) return { p: 1, q: 2 }; return { q: 2, p: 1 } }
export function ret(b: boolean): string { return JSON.stringify(two(b)) }
export function retK(b: boolean): string { return Object.keys(two(b)).join() }
export function condK(b: boolean): string { return Object.keys(b ? { p: 1, q: 2 } : { q: 2, p: 1 }).join() }
export function annK(): string { const t: PQ = { q: 1, p: 2 }; return Object.keys(t).join() }
export function annJ(): string { const t: PQ = { q: 1, p: 2 }; return JSON.stringify(t) }
export function letJ(b: boolean): string { let t = { p: 1, q: 2 }; if (b) t = { q: 3, p: 4 }; return JSON.stringify(t) }
export function nn(b: boolean): string { const u = b ? { p: 1, q: 2 } : undefined; return JSON.stringify(u ?? { q: 2, p: 1 }) }
export function mapJ(xs: readonly number[]): string { return JSON.stringify(xs.map((x) => x > 1 ? { p: x, q: 1 } : { q: 2, p: x })) }
export function mapK(): string { return JSON.stringify([1, 2].map((p) => ({ q: 1, p }))) }
export function opt(): string { return JSON.stringify([{ p: 1 }, { p: 1, q: 2 }]) }
export function opt2(): string { return JSON.stringify([{ p: 1, q: undefined }, { p: 1, q: 2 }]) }
export function nullF(): string { return JSON.stringify([{ p: null }, { p: 1 }]) }
export function push(): string { const l = [{ p: 1, q: 2 }]; l.push({ q: 5, p: 6 }); return JSON.stringify(l) }
export function sat(): string { return JSON.stringify({ q: 1, p: 2 } satisfies PQ) }
export function idf(): string { const f = <T>(x: T): T => x; return JSON.stringify(f({ q: 1, p: 2 })) }
export function idP(): string { const f = <T extends PQ>(x: T): T => x; return JSON.stringify(f({ q: 1, p: 2 })) }
export function wide(): string { const f = <T>(x: T, y: T): readonly T[] => [x, y]; return JSON.stringify(f({ q: 1, p: 2 }, { p: 3, q: 4 })) }
export function fill(): string { return JSON.stringify([{ p: 1, q: 1 }].concat([{ q: 2, p: 2 }])) }
export function spr(): string { const a = [{ p: 1, q: 1 }]; const b = [{ q: 2, p: 2 }]; return JSON.stringify([...a, ...b]) }
export function spO(): string { const a = { p: 1, q: 1 }; const z = { q: 5 }; return JSON.stringify({ ...z, ...a }) }
export function spO2(): string { const a = { p: 1, q: 1 }; return JSON.stringify({ ...a, r: 0, p: 9 }) }
export function spK(): string { const a = { p: 1, q: 1 }; const z = { q: 5 }; return Object.keys({ ...z, ...a }).join() }
export function red(): string { return JSON.stringify([1].reduce((a, x) => ({ q: a.q + x, p: a.p }), { p: 1, q: 1 })) }
export function asC(): string { const C = [{ p: 1, q: 2 }, { q: 2, p: 1 }] as const; return JSON.stringify(C) }
export function valsL(): string { return [{ p: 1, q: 2 }, { q: 2, p: 1 }].map((o) => Object.values(o).join()).join("|") }
export function dictL(): string { const d: Readonly<Record<string, PQ>> = { a: { p: 1, q: 2 }, b: { q: 2, p: 1 } }; return JSON.stringify(Object.values(d)) }
export function find(): string { const r = [{ p: 1, q: 2 }, { q: 2, p: 5 }].find((x) => x.p > 2); return r === undefined ? "-" : JSON.stringify(r) }
export function numO(): string { const d: Readonly<Record<string, number>> = { b: 1, 10: 2, 2: 3, "01": 4, a: 5 }; let s = ""; for (const k of Object.keys(d)) s += k + ";"; return s }
export function undL(): string { return JSON.stringify([{ p: undefined, q: 1 }]) }
export function mk(): string { const m = { p: { a: 1, b: 2 }, q: { b: 2, a: 1 } }; return JSON.stringify(m) }
export function dst(): string { const { x } = { x: { b: 1, a: 2 } }; return JSON.stringify(x) }
