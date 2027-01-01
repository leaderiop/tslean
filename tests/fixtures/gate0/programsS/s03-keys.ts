/** ECMA-262 6.1.7, 10.1.11, 24.1, 24.2: the text that a number becomes as a key, the order of keys, -0 and NaN in a Map or a Set, and what an iteration sees. */
export function numberKey(n: number): string { const d: Record<number, string> = {}; d[n] = "x"; return Object.keys(d).join() }
export function sameKey(a: number, b: number): number { const d: Record<number, number> = {}; d[a] = 1; d[b] = 2; return Object.keys(d).length }
export function readByText(n: number): string { const d: Record<string, string> = { "1": "one", "-1": "minus", "0": "zero", "NaN": "nan", "1e+21": "big", "1.5": "half", "01": "no" }; return d[n] ?? "-" }
export function orderOfKeys(ks: readonly string[]): string { const d: Record<string, number> = {}; for (const k of ks) d[k] = d[k] === undefined ? 1 : d[k] + 1; return JSON.stringify(Object.entries(d)) }
export function limitOfIndex(): string { const d: Record<string, number> = { b: 1, "4294967295": 2, "4294967294": 3, "-1": 4, "10": 5, "9": 6, "1.5": 7, "08": 8, a: 9, "9007199254740991": 10 }; return Object.keys(d).join() }
export function deletedAndBack(): string { const d: Record<string, number> = { a: 1, b: 2, c: 3 }; delete d["a"]; d["a"] = 4; d["b"] = 5; return JSON.stringify(d) }
export function spreadOrder(): string { const d: Record<string, number> = { b: 1, a: 2 }; return JSON.stringify({ a: 0, ...d, b: 9, "2": 0, "1": 0 }) }
export function protoKey(k: string): string { const d: Record<string, number> = Object.fromEntries([[k, 1], ["z", 2]]); return `${Object.keys(d).join()} ${d[k]} ${Object.hasOwn(d, k)}` }
export function mapZero(): string { const m = new Map<number, string>([[-0, "a"]]); m.set(0, "b"); const k = [...m.keys()][0]!; return `${m.size} ${Object.is(k, -0)} ${m.get(-0)}` }
export function setZero(n: number): string { const s = new Set<number>([n, 0, -0, NaN, NaN]); return [...s].map((x) => (Object.is(x, -0) ? "-0" : String(x))).join() }
export function mapNaN(n: number): string { const m = new Map<number, number>(); m.set(NaN, 1); m.set(n, 2); return `${m.size} ${m.get(NaN)} ${m.has(n)}` }
export function mapOverwrite(): string { const m = new Map([["a", 1], ["b", 2]]); m.set("a", 3); m.delete("b"); m.set("b", 4); m.set("c", 5); return JSON.stringify([...m]) }
export function mapSeesSet(): string { const m = new Map([[1, 1]]); const out: number[] = []; for (const [k] of m) { out.push(k); if (k < 4) m.set(k + 1, 0) } return out.join() }
export function mapDeleteAhead(): string { const m = new Map([[1, 1], [2, 2], [3, 3]]); const out: number[] = []; for (const k of m.keys()) { out.push(k); m.delete(k + 1) } return out.join() }
export function mapDeleteAndBack(): string { const m = new Map([[1, 1], [2, 2]]); const out: number[] = []; let n = 0; for (const k of m.keys()) { out.push(k); if (n++ < 3) { m.delete(k); m.set(k, 0) } } return out.join() }
export function setForEachGrows(): string { const s = new Set([1]); const out: number[] = []; s.forEach((x) => { out.push(x); if (x < 4) s.add(x + 1) }); return out.join() }
export function setAlgebra(xs: readonly number[], ys: readonly number[]): string { const a = new Set(xs), b = new Set(ys); return [a.union(b), a.intersection(b), a.difference(b), a.symmetricDifference(b)].map((s) => [...s].join()).join("|") + `${a.isSubsetOf(b)} ${a.isSupersetOf(b)} ${a.isDisjointFrom(b)}` }
export function groupedByNumber(xs: readonly number[]): string { const g = Map.groupBy(xs, (x) => x * 0); return [...g].map(([k, v]) => `${Object.is(k, -0) ? "-0" : k}:${v.join("/")}`).join() }
export function groupedByText(xs: readonly number[]): string { const g = Object.groupBy(xs, (x) => String(x % 3)); return JSON.stringify(Object.entries(g)) }
export function objectKeysInMap(): string { const a = { n: 1 }, b = { n: 1 }; const m = new Map([[a, 1], [b, 2]]); m.set(a, 3); return `${m.size} ${m.get(a)} ${m.get(b)} ${m.get({ n: 1 })}` }
export function jsonOrder(): string { const d = JSON.parse('{"b":1,"2":2,"a":3,"1":4,"b":5}') as Record<string, number>; return Object.keys(d).join() }
export function forInOrder(): string { const d: Record<string, number> = { b: 1, "7": 2, a: 3, "3": 4 }; let t = ""; for (const k in d) t += k; return t }
export function inList(n: number): string { const xs = [1, 2]; return `${n in xs} ${Object.keys(xs).join()} ${Object.entries(xs).join("|")}` }
export function assigned(): string { const t: { a: number; b?: number } = { a: 1 }; const r = Object.assign(t, { b: 2 }, { a: 3 }); r.a = 7; return `${JSON.stringify(t)} ${r === t}` }
export function restKeys(): string { const { a, ...r }: Record<string, number> = { c: 1, a: 2, "1": 3, b: 4 }; return `${a} ${Object.keys(r).join()}` }
