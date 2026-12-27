/** T-P6-334: what stays refused. */
interface F { readonly kids: readonly number[]; readonly n: number }
interface Holder { readonly of: { readonly length: number }; readonly kids: readonly number[] }

// No place says what the elements are.
export function noPlace(fs: readonly F[]): number { return fs.map((f) => ({ ...f, kids: [] })).length }
export function chained(fs: readonly F[]): readonly F[] { return fs.map((f) => ({ ...f, kids: [] })).filter((f) => f.n > 1) }
// The values have a key that their place does not say.
export function extra(fs: readonly F[]): readonly F[] { return fs.map((f) => ({ ...f, kids: [], extra: 1 })) }
// A list at a record, in a member and in what the callback takes.
export function loses(fs: readonly F[]): readonly Holder[] { return fs.map((f) => ({ of: f.kids, kids: [] })) }
export function takes(rows: readonly (readonly number[])[]): readonly F[] { return rows.map((r: { readonly length: number }) => ({ n: { ...r }.length, kids: [] })) }
export function takesFrom(rows: readonly (readonly number[])[]): readonly F[] { return Array.from(rows, (r: { readonly length: number }) => ({ n: { ...r }.length, kids: [] })) }
// `U | readonly U[]` with a list for `U`: the callback may give a row or a list of rows.
export function rowOrRows(fs: readonly F[]): readonly (readonly number[])[] { return fs.flatMap(() => []) }
// `s && []` gives the empty text back too: it has no single carrier here, with `["a"]` neither.
export function andText(s: string): string | readonly string[] { return s && [] }
export function andMaybeText(s: string | undefined): string | readonly string[] | undefined { return s && [] }
// The nils of `o` and those of the place are not the same ones.
export function andOtherNil(o: F | null, d: F | undefined): F | undefined { return (o && { ...o, kids: [] }) ?? d }
export function andBoth(o: F | undefined): readonly number[] | null | undefined { return o && [] }

// Positions that are not the result of the callback.
export function condition(fs: readonly F[]): readonly F[] { return fs.map((f) => ((f.n > 1 && { n: 1, kids: [] }) ? { n: 2, kids: [] } : { ...f, kids: [] })) }
export function andLeft(fs: readonly F[]): readonly (F | undefined)[] { return fs.map((f) => (f.n > 1 ? { n: 1, kids: [] } : undefined) && { ...f, kids: [] }) }
// The type parameter is fixed by the first value too.
export function fixedElsewhere(ns: readonly number[]): F { return ns.reduce((a, x) => ({ n: a.n + x, kids: [] }), { n: 0, kids: [] }) }
// The callback gives a promise of what it returns.
export async function promised(fs: readonly F[]): Promise<readonly F[]> { return await Promise.all(fs.map(async (f) => ({ ...f, kids: [] }))) }
// Which member of the tuple the literal is, is not in the program text.
type Lists = readonly [readonly number[], readonly string[], readonly number[]]
export function afterSpread(fs: readonly F[], p: readonly [readonly number[], readonly string[]]): readonly Lists[] { return fs.map(() => [...p, []]) }
// The key has another type in each variant.
type Kinds = { readonly k: "a"; readonly v: readonly number[] } | { readonly k: "b"; readonly v: readonly string[] }
export function otherVariant(fs: readonly F[]): readonly Kinds[] { return fs.map(() => ({ k: "b", v: [] })) }
// One way of the callback gives no value.
export function returnsNothing(fs: readonly F[]): readonly (F | undefined)[] { return fs.map((f) => { if (f.n > 1) return { n: 1, kids: [] }; return }) }

// `[]` is no value of a record type.
interface Len { readonly length: number }
export function atRecord(): number { const x: Len = []; return x.length }
export function atRecordOr(x: Len | undefined): Len { return x ?? [] }
export function atRecordAnd(o: F | undefined): Len | undefined { return o && [] }
export function atRecordCallback(fs: readonly F[]): readonly Len[] { return fs.map(() => []) }
export function atRecordOrText(): string | Len { return [] }
