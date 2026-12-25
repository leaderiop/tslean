/** T-P6-220: a constant whose initialiser reads a place that is there and holds `undefined`. Every constant is judged against
 * Node and the real Lean compiler. */
interface Box { readonly v: unknown }
interface May { readonly v: number | undefined }
interface Both { readonly v: number | null | undefined }
interface Opt { readonly v?: number; readonly w: unknown }
interface OptU { readonly v?: number | undefined }
interface Und { readonly v: undefined }
interface Nest { readonly b: Box; readonly m: May }
type Alias = unknown
interface Al { readonly v: Alias }
type U = { readonly _tag: "A"; readonly v: unknown } | { readonly _tag: "B"; readonly w: number | undefined }

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v }

// The field of a record, read whole, tested, inspected and passed on.
function box(b: Box): string { return show(b.v) }
function tested(b: Box): string { return b.v === undefined ? "absent" : "present" }
function tag(b: Box): string { return typeof b.v }
function text(b: Box): string { return typeof b.v === "string" ? b.v : "no text" }
function key(b: Box): string { return show(b["v"]) }
function taken({ v }: Box): string { return show(v) }
function takenInside(b: Box): string { const { v } = b; return show(v) }
function named(b: Box): string { const x = b.v; return show(x) }
function arm(b: Box, c: boolean): string { return show(c ? b.v : 1) }
function copy(b: Box): Box { return { v: b.v } }
function spread(b: Box): Box { return { ...b } }
function held(b: Box): unknown { return b.v }
function some(bs: readonly Box[]): string { return bs.some((b) => b.v === undefined) ? "some" : "none" }
function listed(bs: readonly Box[]): readonly unknown[] { return bs.map((b) => b.v) }
function aliased(b: Al): string { return show(b.v) }
function variant(u: U): string { return u._tag === "A" ? show(u.v) : show(u.w) }
export const field = box({ v: undefined })
export const fieldNull = box({ v: null })
export const fieldValue = box({ v: 1 })
export const fieldTested = tested({ v: undefined })
export const fieldTag = tag({ v: undefined })
export const fieldText = text({ v: undefined })
export const fieldKey = key({ v: undefined })
export const fieldTaken = taken({ v: undefined })
export const fieldTakenInside = takenInside({ v: undefined })
export const fieldNamed = named({ v: undefined })
export const fieldArm = arm({ v: undefined }, true)
export const fieldCopied = box(copy({ v: undefined }))
export const fieldSpread = box(spread({ v: undefined }))
export const fieldHeld = show(held({ v: undefined }))
export const fieldSome = some([{ v: 1 }, { v: undefined }])
export const fieldListed = show(listed([{ v: undefined }])[0])
export const fieldAliased = aliased({ v: undefined })
export const fieldVariant = variant({ _tag: "A", v: undefined })
export const fieldVariantMay = variant({ _tag: "B", w: undefined })

// A field of a nested record, and of a record in a tuple.
function nested(n: Nest): string { return show(n.b.v) }
function nestedMay(n: Nest): string { return show(n.m.v) }
function inTuple(t: readonly [Box, number]): string { return show(t[0].v) }
function through(b: Box): string { const d = { b }; return show(d.b.v) }
export const deep = nested({ b: { v: undefined }, m: { v: 1 } })
export const deepMay = nestedMay({ b: { v: 1 }, m: { v: undefined } })
export const deepTuple = inTuple([{ v: undefined }, 1])
export const deepThrough = through({ v: undefined })

// A field typed `T | undefined`, `T | null | undefined`, `undefined`, and an optional one.
function may(m: May): string { return m.v === undefined ? "absent" : "present" }
function mayShown(m: May): string { return show(m.v) }
function mayElse(m: May): string { return (m.v ?? 7) === 7 ? "seven" : "other" }
function both(o: Both): string { return o.v === undefined ? "undefined" : o.v === null ? "null" : "number" }
function und(o: Und): string { return show(o.v) }
function opt(o: Opt): string { return o.v === undefined ? show(o.w) : "number" }
function optU(o: OptU): string { return show(o.v) }
function widened(m: May): string { const b: Box = m; return show(b.v) }
function read<T>(b: { readonly v: T }): T { return b.v }
export const mayAbsent = may({ v: undefined })
export const mayShownAbsent = mayShown({ v: undefined })
export const mayElseAbsent = mayElse({ v: undefined })
export const bothUndefined = both({ v: undefined })
export const bothNull = both({ v: null })
export const undefinedOnly = und({ v: undefined })
export const optAbsent = opt({ w: undefined })
export const optUAbsent = optU({})
export const optUUndefined = optU({ v: undefined })
export const mayWidened = widened({ v: undefined })
export const generic = show(read<number | undefined>({ v: undefined }))
export const genericUnknown = show(read<unknown>({ v: undefined }))

// A nil cast to `unknown` is a value of it.
function cast(x: number | undefined): string { return show(x as unknown) }
function castNull(x: number | null): string { return show(x as unknown) }
function castField(m: May): string { return show(m.v as Alias) }
export const castUndefined = cast(undefined)
export const castNil = castNull(null)
export const castPresent = cast(1)
export const castMay = castField({ v: undefined })
