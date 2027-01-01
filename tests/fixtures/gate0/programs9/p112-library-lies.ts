// declared types of the library that are false for some calls: a theorem that reads the type would be false
export function assignBoth(): string { const r = Object.assign({ a: 1 }, { a: "x" }); return typeof r.a }
export function assignKeep(): string { const r = Object.assign({ a: 1, b: 2 }, { b: 3 }); return `${r.a}${r.b}` }
export function assignOpt(o: { readonly b?: string }): string { const r = Object.assign({ b: 1 }, o); return typeof r.b }
export function holes(): string { const a = new Array<number>(3); return typeof a[0] + String(a.length) }
export function holesFill(): string { const a = new Array<number>(3).fill(7); return a.join() }
export function holesMap(): number { const a = new Array<number>(3).map(() => 1); let n = 0; a.forEach(() => { n++ }); return n }
export function newOne(): number { const a = new Array<number>(3, 4); return a.length }
export function lenUp(): string { const a: number[] = [1]; a.length = 3; return String(a.length) + typeof a[2] }
export function lenDown(): string { const a: number[] = [1, 2, 3]; a.length = 1; return a.join() }
export function sparse(): string { const a: number[] = [1]; a[3] = 4; return `${a.length}|${a.indexOf(4)}|${a.findIndex((x) => x === undefined)}` }
export function sparseEach(): number { const a: number[] = [1]; a[3] = 4; let n = 0; a.forEach(() => { n++ }); return n }
export function fromHoles(): string { const a: number[] = Array.from<number>({ length: 2, 0: 5 }); return a.map((x) => typeof x).join() }
export function spreadOver(o: { readonly a?: number }): string { const r = { a: "s", ...o }; return typeof r.a }
export function spreadUndef(): string { const o: { readonly a?: number | undefined } = { a: undefined }; const r = { a: 1, ...o }; return typeof r.a }
export function everyGuard(xs: readonly (number | string)[]): string { return xs.every((x): x is number => typeof x === "number") ? xs.map((x) => typeof x).join() : "mixed" }
export function entriesOf(): string { const o: Record<string, number> = { b: 1, a: 2, 1: 3, 0: 4 }; return Object.entries(o).map(([k, v]) => k + String(v)).join() }
export function parseI(s: string): string { const n = parseInt(s, 10); return `${n}`.length > 15 ? "long" : `${n}` }
export function numOf(s: string): string { const n = Number(s); return Number.isInteger(n) ? "int" : Number.isNaN(n) ? "nan" : "other" }
export function indexStr(s: string): string { const c = s[9]; return typeof c }
export function recMiss(o: Readonly<Record<"a" | "b", number>>): string { return typeof o.a + typeof o.b }
export function destr(xs: readonly number[]): string { const [a, , b = 9, ...rest] = xs; return `${typeof a}|${typeof b}|${rest.length}` }
export function destrDef(o: { readonly a?: number | undefined; readonly b?: number | null }): string { const { a = 1, b = 2 } = o; return `${a === 1}|${b === null}|${b === 2}` }
export function mapGetU(): string { const m = new Map<string, number | undefined>([["a", undefined]]); return `${m.has("a")}${m.get("a") === undefined}${m.get("b") === undefined}` }
export function setOrder(): string { const s = new Set([3, 1, 2]); s.delete(3); s.add(3); return [...s].join() }
