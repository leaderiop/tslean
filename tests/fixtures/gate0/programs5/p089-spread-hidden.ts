// a spread copies keys that the type does not name
interface Sm { readonly b: number }
interface Op { readonly a?: number | undefined; readonly b: number }
const raw = (): Sm => { const r = { b: 1, a: "x" }; return r }
const und = (): Op => ({ a: undefined, b: 1 })
export function over(): string { const o = { a: 1, ...raw() }; return typeof o.a }
export function under(): string { const o = { ...raw(), a: 1 }; return typeof o.a }
export function viaParam(): string { const f = (s: Sm): string => { const o = { a: 1, ...s }; return typeof o.a }; return f({ ...raw() }) }
export function lit(): string { const r = { b: 1, a: "x" }; const s: Sm = r; const o = { a: 1, ...s }; return typeof o.a }
export function undOver(): string { const o = { a: 1, ...und() }; return typeof o.a }
export function assign(): string { const s: Sm = raw(); const o: { readonly a: number; readonly b: number } = { a: 1, ...s }; return `${o.a}` }
export function list(): string { const r = [{ b: 1, a: "x" }]; const l: readonly Sm[] = r; return l.map((s) => { const o = { a: 1, ...s }; return typeof o.a }).join() }
export function partial(): string { const p: Partial<Op> = raw(); return typeof p.a + String(p.a === undefined) }
export function partial2(): string { const r = { b: 1, a: "x" }; const s: Sm = r; const p: { readonly b: number; readonly a?: number } = s; return typeof p.a }
export function keyed(k: "b"): number { const s: Sm = raw(); return s[k] }
export function rest(): string { const { b, ...r } = { b: 1, a: "x" }; return Object.keys(r).join() + b }
export function restH(): string { const s: Sm = raw(); const { b, ...r } = s; return Object.keys(r).join() + b }
export function dict(): string { const s: Sm = raw(); const d: Record<string, number> = { ...s }; return Object.keys(d).join() }
export function dict2(): number { const r = { b: 1, a: 2 }; const d: Readonly<Record<string, number>> = r; return Object.keys(d).length }
export function pickB(): string { const r = { b: 1, a: "x" }; const d: Pick<typeof r, "b"> = r; return JSON.stringify(d) }
export function omit(): string { const r = { b: 1, a: "x" }; const d: Omit<typeof r, "a"> = r; return JSON.stringify(d) }
export function inter(): string { const o: Sm & { readonly c: number } = { ...raw(), c: 1 }; return JSON.stringify(o) }
