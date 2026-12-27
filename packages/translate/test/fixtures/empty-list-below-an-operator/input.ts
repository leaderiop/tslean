/** T-P6-334: a literal that holds an empty list is of the type of its place, also below `&&` and in what a callback gives back. */
interface F { readonly kids: readonly number[]; readonly n: number }
interface G { readonly f: F; readonly r: readonly F[]; readonly t: readonly [number, readonly number[]] }
type Leaf = { readonly k: "leaf"; readonly n: number } | { readonly k: "node"; readonly kids: readonly number[] }

const size = (fs: readonly F[]): number => fs.reduce((a, f) => a * 10 + f.kids.length + f.n, 0)
const some = (n: number): readonly F[] => [{ n, kids: [1] }, { n: 2, kids: [1, 2] }]
const one = (f: F | undefined): number => (f === undefined ? 90 : f.kids.length * 10 + f.n)
const given = (n: number): F | undefined => (n > 1 ? { n, kids: [1, 2] } : undefined)
const count = (xs: readonly number[] | undefined): number => (xs === undefined ? 90 : xs.length)

function andRecord(o: F | undefined): F | undefined { return o && { n: 1, kids: [] } }
export function and(n: number): number { return one(andRecord(given(n))) }
function andCopy(o: F | undefined): F | undefined { return o && { ...o, kids: [] } }
export function andSpread(n: number): number { return one(andCopy(given(n))) }
function andItems(o: F | undefined): readonly number[] | undefined { return o && [] }
export function andList(n: number): number { return count(andItems(given(n))) }
function andWritten(o: F | undefined): readonly number[] | undefined { return o && [7, o.n] }
export function andFullList(n: number): number { return count(andWritten(given(n))) }
function andKids(o: F | undefined): number | undefined { return o && o.n }
export function andField(n: number): number { return andKids(given(n)) ?? 90 }
function andSame(o: readonly number[] | undefined): readonly number[] | undefined { return o && [] }
export function andOfList(n: number): number { return count(andSame(given(n)?.kids)) }
export function andArgument(n: number): number { const o = given(n); return one(o && { ...o, kids: [] }) }

function mapped(fs: readonly F[]): readonly F[] { return fs.map((f) => ({ n: f.n, kids: [] })) }
export function callback(n: number): number { return size(mapped(some(n))) }
function block(fs: readonly F[]): readonly F[] { return fs.map((f) => { const m = f.n; return { n: m, kids: [] } }) }
export function callbackBlock(n: number): number { return size(block(some(n))) }
function copied(fs: readonly F[]): readonly F[] { return fs.map((f) => ({ ...f, kids: [] })) }
export function callbackSpread(n: number): number { return size(copied(some(n))) }
function lists(fs: readonly F[]): readonly (readonly number[])[] { return fs.map(() => []) }
export function callbackLists(n: number): number { return lists(some(n)).map((l) => l.length + 1).reduce((a, b) => a + b, 0) }
function mixed(fs: readonly F[]): readonly F[] { return fs.map((f) => (f.n > 1 ? f : { ...f, kids: [] })) }
export function callbackArms(n: number): number { return size(mixed(some(n))) }
function returns(fs: readonly F[]): readonly F[] { return fs.map((f) => { if (f.n > 1) return f; return { ...f, kids: [] } }) }
export function callbackReturns(n: number): number { return size(returns(some(n))) }
function orAbsent(fs: readonly F[]): readonly F[] | undefined { return fs.length > 3 ? undefined : fs.map((f) => ({ ...f, kids: [] })) }
export function callbackUnderNil(n: number): number { return size(orAbsent(some(n)) ?? []) }
export function callbackArgument(n: number): number { return size(some(n).map((f) => ({ ...f, kids: [] }))) }
export function callbackLocal(n: number): number { const r: readonly F[] = some(n).map((f) => ({ ...f, kids: [] })); return size(r) }
function deep(fs: readonly F[]): readonly G[] { return fs.map((f) => ({ f: { n: f.n, kids: [] }, r: [{ n: 2, kids: [] }], t: [1, []] })) }
export function callbackDeep(n: number): number { return deep(some(n)).map((g) => g.f.n + g.r.length + g.t[1].length).reduce((a, b) => a + b, 0) }
function grid(rows: readonly (readonly F[])[]): readonly (readonly F[])[] { return rows.map((row) => row.map((f) => ({ ...f, kids: [] }))) }
export function callbackNested(n: number): number { return grid([some(n), some(3)]).map(size).reduce((a, b) => a + b, 0) }
function absentArm(fs: readonly F[]): readonly (F | undefined)[] { return fs.map((f) => (f.n > 2 ? undefined : { ...f, kids: [] })) }
export function callbackNilArm(n: number): number { return absentArm(some(n)).map(one).reduce((a, b) => a + b, 0) }
function presentOnly(fs: readonly (F | undefined)[]): readonly (F | undefined)[] { return fs.map((f) => f && { ...f, kids: [] }) }
export function callbackAnd(n: number): number { return presentOnly([given(n), undefined]).map(one).reduce((a, b) => a + b, 0) }
function variants(fs: readonly F[]): readonly Leaf[] { return fs.map((f) => (f.n > 1 ? { k: "node", kids: [] } : { k: "leaf", n: f.n })) }
export function callbackVariant(n: number): number { return variants(some(n)).map((l) => (l.k === "node" ? l.kids.length + 20 : l.n)).reduce((a, b) => a + b, 0) }
function kinds(fs: readonly F[]): readonly (string | readonly string[])[] { return fs.map((f) => (f.n > 1 ? "a" : [])) }
export function callbackKinds(n: number): number { return kinds(some(n)).map((k) => (typeof k === "string" ? 100 : k.length)).reduce((a, b) => a + b, 0) }
function from(fs: readonly F[]): readonly F[] { return Array.from(fs, (f) => ({ ...f, kids: [] })) }
export function callbackFrom(n: number): number { return size(from(some(n))) }
function flat(fs: readonly F[]): readonly F[] { return fs.flatMap((f) => [{ ...f, kids: [] }]) }
export function flatList(n: number): number { return size(flat(some(n))) }
function flatRecords(fs: readonly F[]): readonly F[] { return fs.flatMap((f) => ({ ...f, kids: [] })) }
export function flatRecord(n: number): number { return size(flatRecords(some(n))) }
function flatSome(fs: readonly F[]): readonly F[] { return fs.flatMap((f) => (f.n > 1 ? [{ ...f, kids: [] }] : [])) }
export function flatArms(n: number): number { return size(flatSome(some(n))) }

// The left side of `||` and `??` may be the nil that the operator replaces.
function replaced(o: F | undefined, d: F): F { return (o && { ...o, kids: [] }) ?? d }
export function andReplaced(n: number): number { return one(replaced(given(n), { n: 5, kids: [1] })) }
function replacedNull(o: F | null, d: F): F { return (o && { ...o, kids: [] }) || d }
export function andReplacedNull(n: number): number { return one(replacedNull(given(n) ?? null, { n: 5, kids: [1] })) }
function twice(o: F | undefined, p: F | undefined, d: F): F { return (o && { ...o, kids: [] }) ?? (p && { ...p, kids: [] }) ?? d }
export function andTwice(n: number): number { return one(twice(given(n), given(n + 1), { n: 5, kids: [1] })) }
function armReplaced(o: F | undefined, c: boolean, d: F): F { return (c ? o && { ...o, kids: [] } : undefined) ?? d }
export function andInArm(n: number): number { return one(armReplaced(given(n), n > 2, { n: 5, kids: [1] })) }
function listReplaced(o: F | undefined, d: readonly number[]): readonly number[] { return (o && []) ?? d }
export function andListReplaced(n: number): number { return listReplaced(given(n), [1, 2]).length }
const someOrNone = (n: number): readonly F[] | undefined => (n > 1 ? some(n) : undefined)
function chain(fs: readonly F[] | undefined): readonly F[] | undefined { return fs?.map((f) => ({ ...f, kids: [] })) }
export function callbackChain(n: number): number { return size(chain(someOrNone(n)) ?? [{ n: 7, kids: [] }]) }
function chainReplaced(fs: readonly F[] | undefined, d: readonly F[]): readonly F[] { return fs?.map((f) => ({ ...f, kids: [] })) ?? d }
export function callbackChainReplaced(n: number): number { return size(chainReplaced(someOrNone(n), some(4))) }

function orNew(fs: readonly (F | undefined)[]): readonly F[] { return fs.map(((f) => (f && { ...f, kids: [] }) ?? { n: 3, kids: [] })) }
export function callbackNullish(n: number): number { return size(orNew([given(n), undefined])) }
function returnsNil(fs: readonly F[]): readonly (F | undefined)[] { return fs.map((f) => { if (f.n > 1) return { ...f, kids: [] }; return undefined }) }
export function callbackReturnsNil(n: number): number { return returnsNil(some(n)).map(one).reduce((a, b) => a + b, 0) }
// A value that has a type of its own keeps it, and is converted at its place.
interface W { readonly kids: readonly number[]; readonly n: number | string }
function same(fs: readonly F[]): readonly W[] { return fs.map((f) => f) }
export function callbackOwnType(n: number): number { return same(some(n)).map((w) => w.kids.length + (typeof w.n === "number" ? w.n : 0)).reduce((a, b) => a * 10 + b, 0) }
// A plain object that is a map lands as a literal with an empty list does.
type Table = Readonly<Record<string, number>>
function andTable(o: F | undefined): Table | undefined { return o && { a: o.n } }
export function andMap(n: number): number { return andTable(given(n))?.["a"] ?? 90 }
function orTable(t: Table | undefined): Table { return t ?? { a: 8 } }
export function orMap(n: number): number { return orTable(andTable(given(n)))["a"] ?? 90 }
