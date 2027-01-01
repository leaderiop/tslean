// things of one Lean type that JavaScript tells apart
export function keysMap(): number { return Object.keys(new Map([["a", 1]])).length }
export function keysMapP(m: ReadonlyMap<string, number>): number { return Object.keys(m).length }
export function valsMap(): number { return Object.values(new Map([["a", 1]])).length }
export function entMap(): string { return Object.entries(new Map([["a", 1]])).map(([k]) => k).join() }
export function keysSet(): number { return Object.keys(new Set(["a"])).length }
export function keysDate(): number { return Object.keys(new Date(0)).length }
export function keysText(): string { return Object.keys("abc").join() }
export function keysTextP(s: string): number { return Object.keys(s).length }
export function keysList(): string { return Object.keys(["x", "y"]).join() }
export function keysListP(xs: readonly number[]): number { return Object.keys(xs).length }
export function valsList(xs: readonly number[]): number { return Object.values(xs).length }
export function entList(): string { return Object.entries(["x"]).map(([k, v]) => k + v).join() }
export function keysNum(): number { return Object.keys(5).length }
export function keysFn(): number { return Object.keys(() => 1).length }
export function spreadMap(): number { const o = { ...new Map([["a", 1]]) }; return Object.keys(o).length }
export function spreadList(): string { const o = { ...["x", "y"] }; return Object.keys(o).join() }
export function asDict(): number { const o: Readonly<Record<string, number>> = {}; return Object.keys(o).length }
export function jsonMap(m: ReadonlyMap<string, number>): string { return JSON.stringify(m) }
export function jsonMap2(): string { return JSON.stringify(new Map([["a", 1]])) }
export function jsonSet(): string { return JSON.stringify(new Set([1])) }
export function jsonDate(): string { return JSON.stringify(new Date(0)) }
export function strMap(): string { return String(new Map([["a", 1]])) }
export function strDate(t: number): string { return String(new Date(t)) }
export function strList(): string { return `${[1, [2, 3]]}` }
export function strObj(): string { return `${{ a: 1 }}` }
export function strFn(): string { return `${() => 1}` }
export function numOf(s: string, b: boolean, d: Date): string { return `${Number(s)} ${Number(b)} ${Number(d)}` }
export function numU(): string { return `${Number(undefined)} ${Number(null)} ${Number([])} ${Number(["5"])}` }
export function dateNum(d: Date): string { return `${+d}` }
export function dateCmp(d: Date): boolean { return d.getTime() === +d }
export function nullVsUndef(a: number | null, b: number | undefined): boolean { return (a ?? undefined) === b }
export function joinNU(): string { return [null, undefined, 1].join("-") }
export function incNU(): string { return `${[null].includes(null)} ${([undefined, 1] as readonly (number | undefined)[]).includes(undefined)}` }
export function bothNU(x: number | null | undefined): string { return x === null ? "n" : x === undefined ? "u" : "v" }
export function litNum(): string { return `${1 as const}${"1"}` }
export function bigNum(): boolean { return BigInt(1) === 1n }
export function bigStr(b: bigint): string { return b.toString() }
export function bigDiv(a: bigint, b: bigint): string { return `${a / b} ${a % b}` }
export function boolKey(): string { const m = new Map<string | number, string>([["1", "s"], [1, "n"]]); return `${m.get(1)}${m.get("1")}${m.size}` }
export function setMix(): number { return new Set<string | number | boolean>(["1", 1, true, "true"]).size }
export function dictNum(): string { const d: Readonly<Record<string, string>> = { "1": "a" }; return d["1"] ?? "none" }
export function dictGet(d: Readonly<Record<string, number>>): number { let n = 0; for (const k of Object.keys(d)) { if (d[k] !== undefined) n++ } return n - Object.keys(d).length }
export function forIn(d: Readonly<Record<string, number>>): string { let s = ""; for (const k in d) s += k; return s }
