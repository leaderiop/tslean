/** T-P6-426: the operand of a spread is at the place of what it spreads into. */
interface F { readonly n: number; readonly kids: readonly F[] }
interface G { readonly n: number }
interface UA { readonly k: "a"; readonly n: number }
interface UB { readonly k: "b"; readonly s: string }
type U = UA | UB
interface Rec { readonly n: number }

function leaf(n: number): F { return { n, kids: [] } }
function gs(n: number): readonly G[] { return [{ n }, { n: n + 2 }] }
function size(x: readonly (F | undefined)[]): number { return x.reduce((a, f) => a * 10 + (f === undefined ? 7 : f.n + f.kids.length), x.length) }
function val(u: U | undefined): number { return u === undefined ? 90 : u.k === "a" ? u.n : u.s.length }
function sum(m: ReadonlyMap<string, U>): number { return m.size * 1000 + val(m.get("x")) * 7 + val(m.get("y")) * 3 + val(m.get("z")) }
function pairs(x: readonly (readonly [string, U])[]): number { return x.reduce((a, p) => a * 10 + p[0].length + val(p[1]), x.length) }
function as(n: number): ReadonlyMap<string, UA> { return new Map<string, UA>([["x", { k: "a", n }], ["y", { k: "a", n: n + 1 }]]) }
function ns(n: number): ReadonlySet<number> { return new Set<number>([n, 2, 5, n]) }

// In a list.
export function ofMap(n: number): number { const r: readonly F[] = [leaf(n), ...gs(n).map((g) => ({ ...g, kids: [] }))]; return size(r) }
export function ofCond(n: number): number { const r: readonly F[] = [...(n > 1 ? [{ n: 1, kids: [] }] : [])]; return size(r) }
export function ofLiteral(n: number): number { const r: readonly F[] = [...[...[{ n, kids: [] }]], ...[{ n: 3, kids: [leaf(n)] }]]; return size(r) }
export function ofNullish(n: number): number { const g: readonly F[] | undefined = n > 1 ? [leaf(n)] : undefined; const r: readonly F[] = [...(g ?? [{ n: 4, kids: [] }])]; return size(r) }
export function ofNullishMap(n: number): number { const m: ReadonlyMap<string, UA> | undefined = n > 1 ? as(n) : undefined; const r: readonly (readonly [string, U])[] = [...(m ?? as(4))]; return pairs(r) }
export function ofNullishMaps(n: number): number { const m: ReadonlyMap<string, UA> | undefined = n > 1 ? as(n) : undefined; return pairs([...(m ?? new Map<string, UA>())]) + entries(...(m || as(5))) }
export function atOption(n: number): number { const r: readonly (F | undefined)[] = [...[{ n, kids: [] }], undefined]; return size(r) }
export function atUnion(n: number): number { const r: string | readonly string[] = [...[String(n), "b"], ...["c"]]; return typeof r === "string" ? 0 : r.length * 10 + (r[0]?.length ?? 4) }
export function atNullable(n: number): number { const x: number[] | undefined = n > 1 ? [n, 3] : undefined; const xs = [...(x ?? [])] as number[] | null; return xs === null ? 0 : xs.length }
export function atOptionalList(n: number): number { const r: { readonly of?: readonly F[] } = { of: [...[{ n, kids: [] }]] }; return size(r.of ?? []) }
export function inReturn(n: number): number { const h = (): readonly F[] => [...[n, 2].map((m) => ({ n: m, kids: [] }))]; return size(h()) }
export function inField(n: number): number { const r: { readonly fs: readonly F[] } = { fs: [...(n > 1 ? [{ n, kids: [...[{ n: 4, kids: [] }]] }] : [])] }; return size(r.fs) }
export function objectBelow(n: number): number { const r: readonly F[] = [...[{ ...{ kids: [] }, n }], ...[n].map((m) => ({ ...{ n: m }, ...{ kids: [] } }))]; return size(r) }
export function ofText(n: number): number { const r: readonly string[] = [...String(n + 9), ..."a\u{1F600}"]; return r.length * 10 + (r[r.length - 1]?.length ?? 0) }
export function ofSet(n: number): number { const r: readonly (number | undefined)[] = [...ns(n), undefined]; return r.reduce<number>((a, b) => a * 10 + (b ?? 6), 0) }

export function tuplesStay(n: number): number { const t: readonly [number, F] | undefined = n > 1 ? [n, { n, kids: [] }] : undefined; const p: readonly [number, string] = [n, "a"]; return (t === undefined ? 3 : t[0] + size([t[1]])) + p[0] + p[1].length }

// In a list of entries.
export function ofEntries(n: number): number { return pairs([...as(n), ["zz", { k: "b", s: "abc" }]]) }
export function numberKeys(n: number): number { const m = new Map<number, UA>([[n, { k: "a", n }], [2, { k: "a", n: 8 }]]); const r: readonly (readonly [number, U])[] = [...m]; return r.reduce((a, p) => a * 10 + p[0] + val(p[1]), 0) }
export function sameType(n: number): number { const r: readonly (readonly [string, UA])[] = [...as(n)]; return pairs(r) + new Map([...as(n)]).size }

// In a constructor.
export function mapCopy(n: number): number { return sum(new Map<string, U>([...as(n)])) }
export function mapMore(n: number): number { return sum(new Map<string, U>([...as(n), ["z", { k: "b", s: "abc" }]])) }
export function mapOver(n: number): number { return sum(new Map<string, U>([...as(n), ["x", { k: "b", s: "abc" }]])) }
export function mapUnder(n: number): number { return sum(new Map<string, U>([["x", { k: "b", s: "abc" }], ...as(n)])) }
export function mapTwo(n: number): number { return sum(new Map<string, U>([...as(n), ...as(n + 3)])) }
export function mapWritten(n: number): number { return sum(new Map<string, U>([["x", { k: "a", n }], ["z", { k: "b", s: "abc" }]])) }
export function mapKinds(n: number): number { const m = new Map<string, string | Rec>([["x", "abcd"], ["z", { n }]]); const [x, z] = [m.get("x"), m.get("z")]; return (typeof x === "string" ? x.length : 50) * 10 + (typeof z === "object" ? z.n : 60) }
export function mapOfLists(n: number): number { const m = new Map<string, readonly F[]>([["x", [{ n, kids: [] }]], ...new Map<string, readonly F[]>([["y", []]])]); return size(m.get("x") ?? []) + size(m.get("y") ?? [leaf(1)]) }
export function setCopy(n: number): number { const s = new Set<number>([...ns(n), 9]); return s.size * 10 + (s.has(n) ? 1 : 0) }

// In the arguments of a call.
function take(...xs: readonly F[]): number { return size(xs) }
function after(a: number, ...xs: readonly F[]): number { return a * 100 + size(xs) }
function units(...xs: readonly U[]): number { return xs.reduce((a, x) => a * 10 + val(x), xs.length) }
function numbers(...xs: readonly number[]): number { return xs.reduce((a, x) => a * 10 + x, 0) }
function texts(a: string, ...xs: readonly string[]): number { return a.length * 100 + xs.length }
function entries(...xs: readonly (readonly [string, U])[]): number { return pairs(xs) }
export function argMap(n: number): number { return take(...gs(n).map((g) => ({ ...g, kids: [] })), leaf(n)) }
export function argLiteral(n: number): number { return after(3, leaf(n), ...[{ n, kids: [] }], ...(n > 1 ? [{ n: 2, kids: [] }] : [])) }
export function argVariant(n: number): number { const a: readonly UA[] = [{ k: "a", n }]; return units(...a, { k: "b", s: "xy" }) }
export function argSet(n: number): number { return numbers(1, ...ns(n), 7) }
export function argText(n: number): number { return texts("ab", ...String(n + 9), ..."xyz", "q") }
export function argEntries(n: number): number { return entries(...as(n), ["z", { k: "b", s: "abc" }]) }
export function argItems(n: number): number { return numbers(...[n, 2], ...([3]), ...(n > 1 ? [n] : []), ...[]) }
export function argOptions(n: number): number { const f = (...xs: readonly (number | undefined)[]): number => xs.reduce<number>((a, x) => a * 10 + (x ?? 4), xs.length); return f(...[n, undefined]) }

// In an object literal.
export function object(n: number): number { const r: F = { ...{ kids: [] }, ...{ n } }; return size([r]) }
export function objectCond(n: number): number { const r: F = { n, ...(n > 1 ? { kids: [] } : { kids: [leaf(n)] }) }; return size([r]) }

// In a constant, which the translator runs.
const M: ReadonlyMap<string, UA> = new Map<string, UA>([["x", { k: "a", n: 1 }], ["y", { k: "a", n: 2 }]])
const SUM: number = [...M, ...M].reduce((t, x) => t * 10 + x[1].n + x[0].length, 0)
export function constant(n: number): number { return n + SUM }
