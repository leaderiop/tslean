// T-P6-263: an object literal that holds an empty list, with a spread and without one, at the record its place demands.
export interface T { readonly kids: readonly number[]; readonly t: string }
export interface F { readonly kids: readonly number[]; readonly n: number }
export interface Q { readonly r: readonly T[]; readonly o: T; readonly n: number }
export interface Pair { readonly p: readonly [readonly number[], string]; readonly n: number }
export interface Rest { readonly n: number }
export interface Named { readonly t: string }
export interface Both { readonly kids: readonly number[]; readonly n: number; readonly t: string }
export interface Wide { readonly kids: readonly number[]; readonly n: number | undefined }
export interface Opt { readonly kids: readonly number[]; readonly n?: number }
export interface OptKids { readonly kids?: readonly number[]; readonly n: number }
export interface Und { readonly kids: readonly number[]; readonly n?: number | undefined; readonly m: number }
export interface Part { readonly n?: number | undefined; readonly m: number }
export interface UndWide { readonly kids: readonly number[]; readonly n?: number | undefined; readonly m: number | undefined }
export interface Deep { readonly q: Q; readonly n: number }
export interface Table { readonly n: number; readonly m: Readonly<Record<string, number>> }
export interface WideTable { readonly n: number | undefined; readonly m: Readonly<Record<string, number>> }
export interface Box { readonly p: Table }
export interface TagA { readonly tag: "a"; readonly n: number }
export interface VA { readonly tag: "a"; readonly kids: readonly number[]; readonly n: number }
export interface VB { readonly tag: "b"; readonly kids: readonly number[] }
export type U = VA | VB
export type V = { readonly tag: "a"; readonly kids: readonly number[]; readonly n: number } | { readonly tag: "c"; readonly c: string }
export type Flag = { readonly ok: true; readonly kids: readonly number[] } | { readonly ok: false; readonly n: number }
export type Alias = F

// The forms of the task.
export const own = (q: F): F => ({ ...q, kids: [] })
export const nestedRecord = (q: Q): Q => ({ ...q, o: { kids: [], t: "" } })
export const nestedArray = (q: Q): Q => ({ ...q, r: [{ kids: [], t: "" }] })
export const noSpread = (q: Q): Q => ({ n: q.n, o: q.o, r: [{ kids: [], t: "" }] })
export const inTuple = (q: Pair): Pair => ({ ...q, p: [[], "x"] })
export const nestedSpread = (d: Deep): Deep => ({ ...d, q: { ...d.q, o: { ...d.q.o, kids: [] } } })

// The value spread is another record than the one demanded.
export const added = (r: Rest): F => ({ ...r, kids: [] })
export const alias = (q: Alias): Alias => ({ ...q, kids: [] })
export const toWide = (q: F): Wide => ({ ...q, kids: [] })
export const toOptional = (q: F): Opt => ({ ...q, kids: [] })
export const optionalKept = (q: Opt): Opt => ({ ...q, kids: [] })
export const undefinedToOptional = (q: { readonly n: number | undefined }): { readonly kids: readonly number[]; readonly n?: number | undefined } => ({ ...q, kids: [] })
export const nothing = (): Partial<F> => ({})
export const nothingUnderNil = (): Partial<F> | undefined => ({})
export const undefinedAdded = (q: Part): UndWide => ({ ...q, kids: [] })
export const wideAdded = (q: Rest): Wide => ({ ...q, kids: [] })
export const optionalList = (q: OptKids): OptKids => ({ ...q, kids: [] })
export const undefinedKept = (q: Und): Und => ({ ...q, kids: [] })
export const undefinedWider = (q: Und): UndWide => ({ ...q, kids: [] })
export const extraKey = (q: Both): F => ({ ...q, kids: [] })

// Several sources, and the place of the spread.
export const several = (n: number, t: string): Both => { const r: Rest = { n }; const s: Named = { t }; return { ...r, kids: [], ...s } }
export const before = (n: number): F => { const r: Rest = { n }; return { kids: [], ...r } }
export const replaced = (kids: readonly number[]): F => { const q: F = { kids, n: 1 }; return { ...{ kids: [] }, ...q } }
export const oneSide = (q: F, c: boolean): F => ({ ...q, ...(c ? { kids: [] } : {}), n: 2 })
export const bothSides = (n: number, c: boolean): F => { const r: Rest = { n }; return { ...r, ...(c ? { kids: [] } : { kids: [n] }) } }
export const emptyBeside = (q: F): F => ({ ...q, ...{}, kids: [] })
export const inOrder = (xs: readonly number[]): Wide => { const q: F = { kids: [xs[0]!], n: 1 }; return { ...q, kids: [], n: xs[1]! } }

// The places that give the literal its type.
export const annotated = (q: F): number => { const x: F = { ...q, kids: [] }; return x.kids.length + x.n }
export const assigned = (q: F): F => { let x: F = q; x = { ...q, kids: [] }; return x }
const take = (f: F | undefined, ...more: readonly F[]): number => (f === undefined ? 0 : f.n + f.kids.length) + more.length
export const argument = (q: F): number => take({ ...q, kids: [] }, { ...q, kids: [] })
export const optional = (q: F): F | undefined => ({ ...q, kids: [] })
export const optionalPlain = (q: F): F | undefined => ({ n: q.n, kids: [] })
export const nullable = (q: F): F | null => ({ ...q, kids: [] })
export const nils = (q: F): F | null | undefined => ({ ...q, kids: [] })
export const nilsPlain = (q: F): F | null | undefined => ({ n: q.n, kids: [] })
export const listed = (q: F): readonly F[] => [{ ...q, kids: [] }, q]
export const branch = (q: F, c: boolean): F => (c ? { ...q, kids: [] } : q)
export const fallback = (q: F, o: F | undefined): F => o ?? { ...q, kids: [] }
export const mapped = (qs: readonly F[]): readonly F[] => qs.map((q): F => ({ ...q, kids: [] }))
export const cast = (q: F): F => ({ ...q, kids: [] }) as F
export const checked = (q: F): F => ({ ...q, kids: [] }) satisfies F

// What holds the literal, or the list alone, is typed by its place too.
export const orElse = (q: F, o: F | undefined): F => o || { ...q, kids: [] }
export const listOrNil = (c: boolean): readonly number[] | undefined => (c ? [] : undefined)
export const viaFunction = (q: F): F => { const make: () => F = () => ({ ...q, kids: [] }); return make() }
export const viaPlain = (n: number): F => { const make: (n: number) => F = (m) => ({ n: m, kids: [] }); return make(n) }
export const viaList = (n: number): readonly number[] => { const make: (n: number) => readonly number[] = (m) => (m > 0 ? [] : [m]); return make(n) }
export const viaEmpty = (): readonly number[] => { const make: () => readonly number[] = () => []; return make() }
export const viaNothing = (): Partial<F> => { const make: () => Partial<F> = () => ({}); return make() }
export const keptMerge = (n: number, t: string): number => { const r: Rest = { n }; const s: Named = { t }; const held = { a: { ...r, ...s } } satisfies { readonly a: { readonly n: number | undefined; readonly t: string } }; return held.a.n }
export const viaBlock = (q: F, c: boolean): F => { const make: (c: boolean) => F = (d) => { if (d) return { ...q, kids: [] }; return q }; return make(c) }
export const viaMerge = (n: number, k: number): Both => { const make: (n: number) => Both = (m) => { const r: Rest = { n: m }; const s: Named = { t: "x" }; return { ...r, ...s, kids: [], n: k } }; return make(n) }

// A union.
export const kinds = (q: F): F | string => ({ ...q, kids: [] })
export const tagWritten = (r: Rest): U => ({ ...r, tag: "a", kids: [] })
export const tagPlain = (n: number): U => ({ n, tag: "a", kids: [] })
export const tagConstant = (r: Rest): U => { const tag = "a"; return { ...r, tag, kids: [] } }
export const tagSpread = (a: TagA): U => ({ ...a, kids: [] })
export const tagOfVariant = (a: VA): U => ({ ...a, kids: [] })
export const tagReplaced = (a: VA): U => ({ ...a, tag: "b", kids: [] })
export const tagOnBothSides = (r: Rest, c: boolean): U => ({ ...r, kids: [], ...(c ? { tag: "a" } : { tag: "a" }) })
export const tagNarrowed = (u: U): U => (u.tag === "a" ? { ...u, kids: [] } : u)
export const tagOfOtherUnion = (v: V): U => (v.tag === "a" ? { ...v, kids: [] } : { tag: "b", kids: [] })
export const tagIntoField = (u: U): VA => (u.tag === "a" ? { ...u, kids: [] } : { tag: "a", kids: [], n: 0 })
export const tagOfOtherIntoField = (v: V): VA => (v.tag === "a" ? { ...v, kids: [] } : { tag: "a", kids: [], n: 0 })
export const tagUnderNil = (r: Rest): U | undefined => ({ ...r, tag: "a", kids: [] })
export const tagBoolean = (r: Rest): Flag => ({ ok: true, kids: [], ...(r.n > 0 ? {} : {}) })

// The other literal typed by its place (T-P6-185): the map of its entries, beside a spread.
export const table = (r: Rest, k: number): Table => ({ ...r, m: { k } })
export const wideTable = (r: Rest, k: number): WideTable => ({ ...r, m: { k } })
export const tableInRecord = (r: Rest, k: number): Box => ({ p: { ...r, m: { k } } })
export const tableExtraKey = (n: number, k: number): Table => { const r: { readonly n: number; readonly t: string } = { n, t: "x" }; return { ...r, m: { k } } }
export const tableMerged = (n: number, k: number): Table => { const r: Rest = { n }; return { ...r, ...(k > 0 ? { m: { k } } : { m: {} }) } }
export const tableBothSides = (n: number, k: number): Table => { const r: Rest = { n }; return { ...r, ...(k > 0 ? { m: { k } } : { m: { k: 1 } }) } }
export const tableMergedInRecord = (n: number, k: number): Box => { const r: Rest = { n }; return { p: { ...r, ...(k > 0 ? { m: { k } } : { m: { k: 1 } }) } } }
