/** T-P6-386: what stays refused: a part of the literal is no value of the type its place demands. */
interface Len { readonly length: number }
interface Holder { readonly of: Len; readonly kids: readonly number[] }
interface Loose { readonly length: number; readonly kids?: readonly number[] }
interface F { readonly kids: readonly number[]; readonly n: number }
interface Opt { readonly a: number; readonly b?: string; readonly kids: readonly number[] }

export function listAtRecord(xs: readonly number[]): readonly Holder[] { const out: Holder[] = []; out.push({ of: xs, kids: [] }); return out }
export function inMap(xs: readonly number[]): ReadonlyMap<string, Holder> { const m = new Map<string, Holder>(); m.set("a", { of: xs, kids: [] }); return m }
export function excess(q: { readonly a: number }): readonly Opt[] { const out: Opt[] = []; out.push({ ...q, kids: [] }); return out }
export function listArm(xs: readonly number[], c: boolean): readonly Loose[] { const out: Loose[] = []; out.push(c ? { length: 1, kids: [] } : xs); return out }
// `[]` may be a row or a list of rows here: Node adds the rows of it, none.
export function ambiguous(rows: readonly (readonly number[])[], row: readonly number[]): readonly (readonly number[])[] { return rows.concat([], row) }
// A record and a list of records in one function: TSIR has no `F | F[]`.
export function mixed(ns: readonly number[]): readonly F[] { return ns.flatMap<F>((k) => { if (k > 1) return { n: k, kids: [] }; return [{ n: k, kids: [] }] }) }
// The list is one of other records: the literal is no element of it.
interface Same { readonly kids: readonly number[]; readonly n: number }
function takes(x: Same | ConcatArray<F>): number { return "n" in x ? x.n : x.length }
export function otherRecord(n: number): number { return takes({ n, kids: [] }) }
// `[]` is no value of a record type, wherever the literal stands: it holds nothing that a flow could refuse.
export function emptyAtRecord(n: number): readonly Holder[] { const out: Holder[] = []; out.push({ of: [], kids: [n] }); return out }
export function emptyInMap(): ReadonlyMap<string, Len> { return new Map<string, Len>([["a", []]]) }
export function emptyInConcat(ls: readonly Len[]): readonly Len[] { return ls.concat([[]]) }
export function emptyInConstant(): boolean { const ls: readonly Len[] = [[]]; return ls.length > 0 }
// One way of the callback gives no value, which `flatMap` adds as `undefined`: `[]` is not all it returns.
export function fallsOff(ns: readonly number[]): number { return ns.flatMap<number | undefined>((k) => { if (k > 1) return [] }).length }
export function returnsNothing(ns: readonly number[]): number { return ns.flatMap<number | undefined>((k) => { if (k > 1) return []; return }).length }
