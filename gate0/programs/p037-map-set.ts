export function nan(): string { const m = new Map<number, string>([[NaN, "a"], [NaN, "b"], [0, "z"], [-0, "y"]]); return `${m.size} ${m.get(NaN)} ${m.get(0)}` }
export function order(es: readonly (readonly [string, number])[]): string { const m = new Map(es); return [...m].map(([k, v]) => k + v).join() }
export function readd(): string { const m = new Map([["a", 1], ["b", 2]]); m.delete("a"); m.set("a", 3); m.set("b", 9); return [...m.keys()].join() + [...m.values()].join() }
export function del(): string { const s = new Set(["a"]); return `${s.delete("a")} ${s.delete("a")} ${s.size}` }
export function chars(s: string): number { return new Set(s).size }
export function uniq(xs: readonly number[]): readonly number[] { return [...new Set(xs)] }
export function inter(a: readonly number[], b: readonly number[]): string { const x = new Set(a); const y = new Set(b); return [...x.intersection(y)].join() + [...x.union(y)].join() + [...x.difference(y)].join() }
export function group(ws: readonly string[]): string { const m = new Map<string, string[]>(); for (const w of ws) { const k = w.charAt(0); const l = m.get(k); if (l === undefined) m.set(k, [w]); else l.push(w) } return JSON.stringify([...m]) }
export function jsonMap(): string { return JSON.stringify(new Map([["a", 1]])) + JSON.stringify({ s: new Set([1]) }) }
export function spreadMap(): string { return JSON.stringify({ ...new Map([["a", 1]]) }) }
export function keysMap(): number { return Object.keys(new Map([["a", 1]])).length }
export function counts(s: string): ReadonlyMap<string, number> { const m = new Map<string, number>(); for (const c of s) m.set(c, (m.get(c) ?? 0) + 1); return m }
export function num(): string { const m = new Map<number | string, string>([[1, "n"], ["1", "s"]]); return `${m.size}` }
export function each(m: ReadonlyMap<string, number>): string { let s = ""; m.forEach((v, k) => { s += k + v }); return s }
export function clear(): number { const a = new Map([["a", 1]]); const b = a; b.clear(); return a.size }
