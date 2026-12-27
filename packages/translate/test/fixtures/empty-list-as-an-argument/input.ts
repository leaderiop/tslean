/** T-P6-386: a literal that holds an empty list, as the argument of a built-in, is of the type that its place demands. */
interface F { readonly kids: readonly number[]; readonly n: number }
interface Deep { readonly of: F; readonly rows: readonly (readonly number[])[] }
interface Bag { readonly m: Readonly<Record<string, number>>; readonly n: number }
interface Opt { readonly n: number; readonly s?: string }
type Leaf = { readonly k: "leaf"; readonly n: number } | { readonly k: "node"; readonly kids: readonly number[] }
const size = (fs: readonly F[]): number => fs.reduce((a, f) => a + f.kids.length + f.n, 0)

function pushed(n: number): readonly F[] { const out: F[] = []; out.push({ n, kids: [] }); return out }
export function push(n: number): number { return size(pushed(n)) }
function pushedTwo(n: number): readonly F[] { const out: F[] = []; out.push({ n, kids: [] }, { n, kids: [1, 2] }); return out }
export function pushTwo(n: number): number { return size(pushedTwo(n)) }
function pushedSpread(q: F): readonly F[] { const out: F[] = []; out.push({ ...q, kids: [] }); return out }
export function pushSpread(n: number): number { return size(pushedSpread({ n, kids: [1] })) }
function unshifted(n: number): readonly F[] { const out: F[] = [{ n, kids: [1] }]; out.unshift({ n: 5, kids: [] }); return out }
export function unshift(n: number): number { const out = unshifted(n); return (out[0]?.kids.length ?? 9) * 100 + size(out) }
function stored(n: number): ReadonlyMap<string, F> { const m = new Map<string, F>(); m.set("a", { n, kids: [] }); return m }
export function mapSet(n: number): number { const m = stored(n); return (m.get("a")?.kids.length ?? 9) + (m.get("a")?.n ?? 9) }
function pushedList(n: number): readonly (readonly F[])[] { const out: (readonly F[])[] = []; out.push([{ n, kids: [] }]); return out }
export function pushList(n: number): number { return pushedList(n).map(size).reduce((a, b) => a + b, 0) }
function pushedNested(n: number): readonly Deep[] { const out: Deep[] = []; out.push({ of: { n, kids: [] }, rows: [[], [n]] }); return out }
export function nested(n: number): number { return pushedNested(n).map((d) => d.rows.length + d.of.n).reduce((a, b) => a + b, 0) }
function pushedEither(n: number): readonly F[] { const out: F[] = []; out.push(n > 1 ? { n, kids: [] } : { n, kids: [1] }); return out }
export function either(n: number): number { return size(pushedEither(n)) }
function leaves(n: number): readonly Leaf[] { const out: Leaf[] = []; out.push({ k: "node", kids: [] }); out.push({ k: "leaf", n }); return out }
export function variant(n: number): number { return leaves(n).map((l) => (l.k === "node" ? l.kids.length : l.n)).reduce((a, b) => a + b, 0) }
function bags(n: number): readonly Bag[] { const out: Bag[] = []; out.push({ m: {}, n }); return out }
export function map(n: number): number { return bags(n).map((b) => (b.m["a"] ?? 3) + b.n).reduce((a, b) => a + b, 0) }
function parenthesised(n: number): readonly F[] { const out: F[] = []; out.push(({ n, kids: [] }) satisfies F); return out }
export function parenthesized(n: number): number { return size(parenthesised(n)) }
export function fill(n: number): number { return size([{ n: 7, kids: [1] }, { n: 8, kids: [1] }].fill({ n, kids: [] })) }
export function concat(n: number): number { const out: readonly F[] = [{ n, kids: [1] }]; return size(out.concat({ n, kids: [] })) }
export function concatList(n: number): number { const out: readonly F[] = [{ n, kids: [1] }]; return size(out.concat([{ n, kids: [] }], { n: 2, kids: [] })) }
export function newMap(n: number): number { const m = new Map<string, F>([["a", { n, kids: [] }], ["b", { n, kids: [1] }]]); return (m.get("a")?.kids.length ?? 9) + (m.get("b")?.kids.length ?? 9) + m.size }
export function newMapWritten(n: number): number { const m = new Map<string, Opt>([["a", { n }], ["b", { n, s: "x" }]]); return (m.get("a")?.s === undefined ? 1 : 0) + (m.get("b")?.s === "x" ? 2 : 0) }
export function callback(n: number): number { return size([n, 2].map<F>((k) => ({ n: k, kids: [] }))) }
export function callbackSpread(n: number): number { const fs: readonly F[] = [{ n, kids: [1] }, { n: 2, kids: [1, 2] }]; return size(fs.map<F>((f) => ({ ...f, kids: [] }))) }
export function flatCallback(n: number): number { return size([n, 2].flatMap<F>((k) => ({ n: k, kids: [] }))) }
export function flatCallbackLists(n: number): number { return size([n, 2].flatMap<F>((k) => (k > 1 ? [{ n: k, kids: [] }] : []))) }
export function flatCallbackReturns(n: number): number { return size([n, 2].flatMap<F>((k) => { if (k > 1) return []; return [{ n: k, kids: [] }] })) }
export function concatVariant(n: number): number { const out: readonly Leaf[] = [{ k: "leaf", n }]; return out.concat({ k: "node", kids: [] }).map((l) => (l.k === "node" ? l.kids.length + 10 : l.n)).reduce((a, b) => a + b, 0) }
export function newMapOfMaps(n: number): number { const m = new Map<string, Bag>([["a", { m: { a: n }, n }], ["b", { m: {}, n: 1 }]]); return (m.get("a")?.m["a"] ?? 50) + (m.get("b")?.m["a"] ?? 60) }
export function concatRows(n: number): number { const rows: readonly (readonly number[])[] = [[n], [1, 2]]; return rows.concat([]).length * 10 + rows.concat([[]]).length }
export function flatCallbackEveryWay(n: number): number { return size([n, 2].flatMap<F>((k) => { for (const x of [k]) { if (x > 1) return [] } switch (k) { case 1: return [{ n: k, kids: [] }]; default: return [{ n: 3, kids: [k] }] } })) }
