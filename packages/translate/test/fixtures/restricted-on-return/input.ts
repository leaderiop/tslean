/** T-P6-299: a builder that `Object.freeze`, `Object.seal` or `Object.preventExtensions` restricts as it leaves the function. */
type Numbers = readonly number[]
const total = (xs: Numbers): number => xs.reduce((sum, x) => sum * 10 + x, 0)

function frozen(n: number): Numbers { const out = [n]; out.push(2); return Object.freeze(out) }
export const freeze = (n: number): number => total(frozen(n))
function sealed(n: number): Numbers { const out = [n]; out.push(2); return Object.seal(out) }
export const seal = (n: number): number => total(sealed(n))
function prevented(n: number): Numbers { const out = [n]; out.push(2); return Object.preventExtensions(out) }
export const prevent = (n: number): number => total(prevented(n))
function twice(n: number): Numbers { const out = [n]; out.push(2); return Object.freeze(Object.seal(out)) }
export const nested = (n: number): number => total(twice(n))
function castAfter(n: number): Numbers { const out = [n]; out.push(2); return Object.freeze(out) as Numbers }
export const cast = (n: number): number => total(castAfter(n))
function castBefore(n: number): Numbers { const out = [n]; out.push(2); return Object.freeze(out as Numbers) }
export const castInside = (n: number): number => total(castBefore(n))
function castAlone(n: number): Numbers { const out = [n]; out.push(2); return out as Numbers }
export const castOnly = (n: number): number => total(castAlone(n))
function unchanged(n: number): Numbers { const out = [n, 2]; return Object.freeze(out) }
export const noWrite = (n: number): number => total(unchanged(n))
function either(n: number): Numbers { const out = [n]; if (n > 1) return Object.freeze(out); out.push(2); return out }
export const early = (n: number): number => total(either(n))
function looped(n: number): Numbers { const out: number[] = []; for (const x of [n, 1, 2]) { if (x === 1) continue; out.push(x) } return Object.freeze(out) }
export const loop = (n: number): number => total(looped(n))
export const lambda = (n: number): number => [n, 1].map((x) => { const out = [x]; out.push(2); return Object.freeze(out) }).reduce((sum, xs) => sum * 100 + total(xs), 0)

function sealedMap(n: number): ReadonlyMap<string, number> { const m = new Map<string, number>(); m.set("a", n); return Object.seal(m) }
export const map = (n: number): number => sealedMap(n).get("a") ?? -1
function sealedSet(n: number): ReadonlySet<number> { const s = new Set<number>(); s.add(n); return Object.seal(s) }
export const set = (n: number): number => (sealedSet(n).has(2) ? sealedSet(n).size : 0)
function frozenRecord(n: number): { readonly n: number } { const o = { n }; return Object.freeze(o) }
export const record = (n: number): number => frozenRecord(n).n

// The caller holds a map that it can still write: the restriction says nothing of its entries.
function openMap(): Map<string, number> { const m = new Map<string, number>(); m.set("a", 1); return Object.seal(m) }
export function writtenByCaller(n: number): number { const m = openMap(); m.set("b", n); return m.size + (m.get("b") ?? 0) }
// The finally block reads the builder and writes nothing; no call in the try block can throw (T-P6-322).
function readInFinally(n: number): Numbers { const out = [n]; let read = 0; try { out.push(2); return Object.freeze(out) } finally { read = out.length } }
export const finallyRead = (n: number): number => total(readInFinally(n))
