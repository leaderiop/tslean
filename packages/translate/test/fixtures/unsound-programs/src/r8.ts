export const cfg: { v: number } = { v: 0 }
export function readCfg(): number { return cfg.v }
export const tab: number[] = [1]
export function readTab(): number { return tab.length }
type A = { readonly _tag: "A"; readonly v: number }
type Ok = { readonly ok: true; readonly v: number }
const tagOf = (a: A): string => a._tag
export function q1(t: string): string { const a: A = { _tag: t as "A", v: 1 }; return a._tag }
export function q1D(): string { return q1("Q") }
export function q2(t: string): string { const k = t as "A"; const a: A = { _tag: k, v: 1 }; return tagOf(a) }
export function q2D(): string { return q2("Q") }
export function q3(t: "A"): string { return tagOf({ _tag: t, v: 1 }) }
export function q3D(): string { return q3("Q" as string as "A") }
export function q4(a: A, t: string): string { const b: A = { ...a, _tag: t as "A" }; return b._tag }
export function q4D(): string { return q4({ _tag: "A", v: 1 }, "Q") }
export function q5(b: boolean): boolean { const r: Ok = { ok: b as true, v: 1 }; return r.ok }
export function q5D(): boolean { return q5(false) }
function fill<T>(n: number): T[] { return Array.from({ length: n }) }
export function p1(): number { let c = 0; for (const x of fill<number>(2)) if (x === undefined) c++; return c }
export function p2(): string { return Array.from<number>({ length: 1 }).map((x) => typeof x)[0] ?? "none" }
export function p3(): boolean { return Array.from<number>({ length: 1 }).every((x) => typeof x === "number") }
export function p4(): number { const xs: string[] = Array.from({ length: 2 }); return xs.filter((x) => x === undefined).length }
const five = (): number => 5
function run<T>(f: () => T): T { return f() }
export function o1(): boolean { return run<void>(five) === undefined }
export function o2(): boolean { const r: { readonly cb: () => void } = { cb: five }; const c = r.cb; return c() === undefined }
export function o3(): boolean { const fs: readonly (() => void)[] = [five]; let ok = true; for (const f of fs) ok = f() === undefined; return ok }
export function o4(r: { readonly cb: () => void }): boolean { const c = r.cb; return c() === undefined }
export function o5(f: () => void): string { const x: unknown = f(); return typeof x }
export function o6(xs: readonly number[], f: (x: number) => void): number { let n = 0; for (const y of xs.map(f)) if (y === undefined) n++; return n }
