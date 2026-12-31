/** T-P6-265: `readonly f?: T` and `NonNullable<T>` in a generic function, with `T` bound to a type without and with nils. */

interface Box<T> { readonly f?: T }
interface Rec { readonly n: number }
type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string }

function orElse<T>(o: Box<T>, d: T): T { return o.f !== undefined ? o.f : d }
function orNil<T>(o: Box<T>, d: T): T { return o.f ?? d }
function kindOf<T>(o: Box<T>): number { return o.f === undefined ? 0 : o.f === null ? 1 : 2 }
function boxed<T>(x: T): Box<T> { return { f: x } }
function empty<T>(): Box<T> { return {} }
function again<T>(o: Box<T>): Box<T> { return { ...o } }
function same<T>(x: NonNullable<T>): NonNullable<T> { return x }
function present<T>(x: T, d: NonNullable<T>): NonNullable<T> { return x ?? d }

const text = (k: number): Box<string> => (k === 0 ? {} : { f: k === 1 ? "" : "t" })
const textOrNull = (k: number): Box<string | null> => (k === 0 ? {} : { f: k === 1 ? null : k === 2 ? "" : "t" })
const textOrUndef = (k: number): Box<string | undefined> => (k === 0 ? {} : { f: k === 1 ? undefined : k === 2 ? "" : "t" })
const textOrBoth = (k: number): Box<string | null | undefined> => (k === 0 ? {} : { f: k === 1 ? null : k === 2 ? undefined : "t" })
const rec = (k: number): Box<Rec> => (k === 0 ? {} : { f: { n: k } })
const recOrNull = (k: number): Box<Rec | null> => (k === 0 ? {} : { f: k === 1 ? null : { n: k } })
const shape = (k: number): Box<Shape> => (k === 0 ? {} : { f: k === 1 ? { k: "a", n: 1 } : { k: "b", s: "x" } })
const shapeOrNull = (k: number): Box<Shape | null> => (k === 0 ? {} : { f: k === 1 ? null : { k: "a", n: k } })
const shown = (s: Shape): string => (s.k === "a" ? "a" + String(s.n) : "b" + s.s)

export const elseText = (k: number): string => orElse(text(k), "d")
export const elseTextOrNull = (k: number): string => orElse<string | null>(textOrNull(k), "d") ?? "null"
export const elseTextOrUndef = (k: number): string => orElse<string | undefined>(textOrUndef(k), "d") ?? "undefined"
export const elseTextOrBoth = (k: number): string => { const v = orElse<string | null | undefined>(textOrBoth(k), "d"); return v === null ? "null" : v === undefined ? "undefined" : v }
export const elseRec = (k: number): number => orElse(rec(k), { n: 9 }).n
export const elseRecOrNull = (k: number): number => orElse<Rec | null>(recOrNull(k), { n: 9 })?.n ?? -1
export const elseShape = (k: number): string => shown(orElse<Shape>(shape(k), { k: "b", s: "d" }))
export const elseShapeOrNull = (k: number): string => { const v = orElse<Shape | null>(shapeOrNull(k), { k: "b", s: "d" }); return v === null ? "null" : shown(v) }

export const nilText = (k: number): string => orNil(text(k), "d")
export const nilTextOrNull = (k: number): string => orNil<string | null>(textOrNull(k), "d") ?? "null"
export const kindText = (k: number): number => kindOf(text(k))
export const kindTextOrNull = (k: number): number => kindOf(textOrNull(k))
export const kindTextOrUndef = (k: number): number => kindOf(textOrUndef(k))
export const kindTextOrBoth = (k: number): number => kindOf(textOrBoth(k))
export const kindRecOrNull = (k: number): number => kindOf(recOrNull(k))

export const boxedText = (k: number): string => orElse(boxed(k === 0 ? "" : "t"), "d")
export const boxedNull = (k: number): number => kindOf(boxed<string | null>(k === 0 ? null : "t"))
export const boxedUndef = (k: number): number => kindOf(boxed<string | undefined>(k === 0 ? undefined : "t"))
export const emptyBox = (k: number): number => kindOf(empty<string | null>()) + k
export const againNull = (k: number): number => kindOf(again(textOrNull(k)))

export const sameText = (k: number): string => same<string>(k === 0 ? "" : "t")
export const sameTextOrUndef = (k: number): string => same<string | undefined>(k === 0 ? "" : "t")
export const sameTextOrNull = (k: number): string => same<string | null>(k === 0 ? "" : "t")
export const sameTextOrBoth = (k: number): string => same<string | null | undefined>(k === 0 ? "" : "t")
export const sameRec = (k: number): number => same<Rec | undefined>({ n: k }).n
export const sameShape = (k: number): string => shown(same<Shape | null>(k === 0 ? { k: "a", n: 1 } : { k: "b", s: "x" }))
export const presentText = (k: number): string => present<string | null>(k === 0 ? null : k === 1 ? "" : "t", "d")
export const presentUndef = (k: number): string => present<string | undefined>(k === 0 ? undefined : k === 1 ? "" : "t", "d")

interface Full<T> { readonly g: NonNullable<T>; readonly more?: Box<T> }
type MaybeShape = Shape | undefined
function full<T>(x: T, d: NonNullable<T>): Full<T> { return x === null || x === undefined ? { g: d } : { g: x, more: { f: x } } }
function inner<T>(o: Full<T>): number { return o.more === undefined ? 5 : o.more.f === undefined ? 0 : o.more.f === null ? 1 : 2 }
function swapped<A, B>(a: Box<A>, b: Box<B>): number { return (b.f === undefined ? 0 : b.f === null ? 1 : 2) * 10 + (a.f === undefined ? 0 : a.f === null ? 1 : 2) }
function listOf<T>(o: Box<T>): readonly NonNullable<T>[] { return o.f === undefined || o.f === null ? [] : [o.f] }
function chosen<T>(o: Box<T>, d: T): T { const { f = d } = o; return f }

export const fullText = (k: number): string => full<string | null>(k === 0 ? null : k === 1 ? "" : "t", "d").g
export const innerNull = (k: number): number => inner(full<string | null>(k === 0 ? null : "t", "d"))
export const innerRec = (k: number): number => { const f = full<Rec | undefined>(k === 0 ? undefined : { n: k }, { n: 9 }); return f.g.n * 10 + inner(f) }
export const swappedBoth = (k: number): number => swapped(textOrNull(k), rec(k))
export const listed = (k: number): number => listOf(textOrNull(k)).length
export const chosenText = (k: number): string => chosen(text(k), "d")
export const chosenNull = (k: number): string => chosen<string | null>(textOrNull(k), "d") ?? "null"
export const flag = (k: number): number => kindOf<boolean | null>(k === 0 ? {} : { f: k === 1 ? null : k === 2 })
export const flagElse = (k: number): string => String(orElse<boolean>(k === 0 ? {} : { f: k === 1 }, k === 2))
export const aliased = (k: number): string => shown(same<MaybeShape>(k === 0 ? { k: "a", n: 1 } : { k: "b", s: "x" }))
export const aliasedKind = (k: number): number => kindOf<MaybeShape>(k === 0 ? {} : { f: k === 1 ? undefined : { k: "a", n: 1 } })

/* `NoInfer` hides the nils of its argument in the same way. */
interface Hidden<T> { readonly f?: NoInfer<T> }
function kindHidden<T>(o: Hidden<T>): number { return o.f === undefined ? 0 : o.f === null ? 1 : 2 }
function elseHidden<T>(o: Hidden<T>, d: T): T { return o.f !== undefined ? o.f : d }
export const hiddenNull = (k: number): number => kindHidden<string | null>(k === 0 ? {} : { f: k === 1 ? null : "x" })
export const hiddenBoth = (k: number): number => kindHidden<string | null | undefined>(k === 0 ? {} : { f: k === 1 ? null : k === 2 ? undefined : "x" })
export const hiddenElse = (k: number): string => elseHidden<string | null>(k === 0 ? {} : { f: k === 1 ? null : "x" }, "d") ?? "null"
export const hiddenRec = (k: number): number => { const b: { readonly g?: NoInfer<Rec | null> } = k === 0 ? {} : { g: k === 1 ? null : { n: k } }; return b.g === undefined ? 0 : b.g === null ? 1 : b.g.n }
export const hiddenUndef = (k: number): number => { const b: { readonly g?: NoInfer<Rec | undefined> } = k === 0 ? {} : { g: k === 1 ? undefined : { n: k } }; return b.g === undefined ? 0 : b.g.n }
/* A spread of a field that has no `undefined`. */
function overridden<T>(x: Box<T>, d: T): T { const b: Box<T> = x.f === undefined ? {} : { f: x.f }; const r = { f: d, ...b }; return r.f }
export const overriddenText = (k: number): string => overridden<string>(text(k), "d")

/* `T | undefined` of a parameter, with a `T` that has `undefined`: one option. */
function elseParam<T>(e: T | undefined, d: T): T { return e !== undefined ? e : d }
export const paramUndef = (k: number): string => elseParam<string | undefined>(k === 0 ? undefined : k === 1 ? "" : "t", k === 3 ? undefined : "d") ?? "undefined"
export const paramUndefTwice = (k: number): string => elseParam<string | undefined>(k === 0 ? undefined : k === 1 ? "" : "t", undefined) ?? "undefined"
