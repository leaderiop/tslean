/** T-P6-253: a type predicate claims that a place `T | undefined` (or `null`, or both) is an intersection without the nil, a type the
 * model has no shape for. Each predicate is true of a nil, where its claim is false, and false of the one value it names. */
interface Truth { readonly toBool: boolean }
type Lit = "a" | "bcd"
const Level = { Low: "low", High: "high" } as const
type Level = (typeof Level)[keyof typeof Level]
const isText = (x: string | undefined): x is string & Truth => x !== ""
const isTextNull = (x: string | null): x is string & Truth => x !== ""
const isTextNils = (x: string | null | undefined): x is string & Truth => x === undefined || x === null || x.length !== 0
// A claim that keeps one nil, or both.
const isTextOrUndefined = (x: string | null | undefined): x is (string & Truth) | undefined => x === undefined || x === null || x.length !== 0
const isTextOrNull = (x: string | null | undefined): x is (string & Truth) | null => x === undefined || x === null || x.length !== 0
const isTextOrNil = (x: string | null | undefined): x is (string & Truth) | null | undefined => x === undefined || x === null || x.length !== 0
const isInferred = (x: string | undefined): x is NoInfer<(string & Truth) | undefined> => x !== ""
const isLit = (x: Lit | undefined): x is Lit & Truth => x !== "a"
const isLevel = (x: Level | null): x is Level & Truth => x !== Level.Low
const isNumber = (x: number | undefined): x is number & Truth => x !== 0
const isList = (x: readonly number[] | undefined): x is readonly number[] & Truth => x === undefined || x.length !== 0
const isListNils = (x: readonly number[] | null | undefined): x is readonly number[] & Truth => x === undefined || x === null || x.length !== 0
const isSet = (x: ReadonlySet<string> | undefined): x is ReadonlySet<string> & Truth => x === undefined || x.size !== 0
const isMap = (x: ReadonlyMap<string, number> | null): x is ReadonlyMap<string, number> & Truth => x === null || x.size !== 0
const isDate = (x: Date | undefined): x is Date & Truth => x === undefined || x.getTime() !== 0
const isDateNils = (x: Date | null | undefined): x is Date & Truth => x === undefined || x === null || x.getTime() !== 0
// A union of intersections leaves the nil out too.
const isKinds = (x: string | number | undefined): x is (string & Truth) | (number & Truth) => x !== ""
const isBoth = (x: string | undefined): x is (string & Truth) | (string & { readonly other: number }) => x !== ""
function assertText(x: string | undefined): asserts x is string & Truth { if (x === "") throw new Error("empty") }
const sizeOf = (s: string): number => s.length

export function length(e: string | undefined): number { return isText(e) ? e.length : 0 }
export function element(e: string | undefined): string | undefined { return isText(e) ? e[0] : "" }
export function returned(e: string | undefined): string { return isText(e) ? e : "" }
export function returnedWide(e: string | undefined): string | undefined { return isText(e) ? e : "" }
export function passed(e: string | undefined): number { return isText(e) ? sizeOf(e) : 0 }
export function template(e: string | undefined): string { return isText(e) ? `${e}!` : "" }
export function shorthand(e: string | undefined): { readonly e: string } { return isText(e) ? { e } : { e: "" } }
export function listed(e: string | undefined): readonly string[] { return isText(e) ? [e] : [] }
export function negated(e: string | undefined): boolean { return isText(e) ? !e : true }
export function andLength(e: string | undefined): boolean { return isText(e) && e.length > 1 }
export function closure(e: string | undefined): number { if (!isText(e)) return 0; const f = (): number => e.length; return f() }
export function asserted(e: string | undefined): number { assertText(e); return e.length }
export function optional(e?: string): number { return isText(e) ? e.length : 0 }
export function loop(xs: readonly (string | undefined)[]): number { let n = 0; for (const x of xs) if (isText(x)) n += x.length; return n }
export function callback(xs: readonly (string | undefined)[]): readonly number[] { return xs.map((x) => (isText(x) ? x.length : 0)) }
export function reassigned(p: string | undefined, r: string | undefined): number { let e = p; let n = 0; for (let i = 0; i < 2; i++) { if (isText(e)) { n += e.length; e = r } } return n }
export function bang(e: string | undefined): string { return isText(e) ? e! : "" }
// The nil itself is asked of the value, whatever the claim.
export function tested(e: string | undefined): boolean { return isText(e) ? e === undefined : false }
export function nullLength(e: string | null): number { return isTextNull(e) ? e.length : 0 }
export function nullReturned(e: string | null): string { return isTextNull(e) ? e : "" }
export function nullElement(e: string | null): string | undefined { return isTextNull(e) ? e[0] : "" }
export function nilsLength(e: string | null | undefined): number { return isTextNils(e) ? e.length : 0 }
export function nilsReturned(e: string | null | undefined): string { return isTextNils(e) ? e : "" }
export function nilsElement(e: string | null | undefined): string | undefined { return isTextNils(e) ? e[0] : "" }
export function keepsUndefined(e: string | null | undefined): string | undefined { return isTextOrUndefined(e) ? e : "" }
export function keepsUndefinedLength(e: string | null | undefined): number | undefined { return isTextOrUndefined(e) ? e?.length : 0 }
export function keepsInferred(e: string | undefined): string | undefined { return isInferred(e) ? e : "" }
export function keepsNull(e: string | null | undefined): string | null { return isTextOrNull(e) ? e : "" }
export function keepsNils(e: string | null | undefined): string | null | undefined { return isTextOrNil(e) ? e : "" }
export function litLength(e: Lit | undefined): number { return isLit(e) ? e.length : 0 }
export function litReturned(e: Lit | undefined): Lit { return isLit(e) ? e : "a" }
export function levelReturned(e: Level | null): Level { return isLevel(e) ? e : Level.High }
export function levelLength(e: Level | null): number { return isLevel(e) ? e.length : 0 }
export function added(e: number | undefined): number { return isNumber(e) ? e + 1 : 0 }
export function listLength(e: readonly number[] | undefined): number { return isList(e) ? e.length : 9 }
export function listElement(e: readonly number[] | undefined): number | undefined { return isList(e) ? e[0] : 9 }
export function listReturned(e: readonly number[] | undefined): readonly number[] { return isList(e) ? e : [9] }
export function listNils(e: readonly number[] | null | undefined): number { return isListNils(e) ? e.length : 9 }
export function setSize(e: ReadonlySet<string> | undefined): number { return isSet(e) ? e.size : 9 }
export function setHas(e: ReadonlySet<string> | undefined): boolean { return isSet(e) ? e.has("a") : false }
export function mapSize(e: ReadonlyMap<string, number> | null): number { return isMap(e) ? e.size : 9 }
export function dateTime(e: Date | undefined): number { return isDate(e) ? e.getTime() : 9 }
export function dateNils(e: Date | null | undefined): number { return isDateNils(e) ? e.getTime() : 9 }
export function kindsReturned(e: string | number | undefined): string | number { return isKinds(e) ? e : 9 }
export function bothLength(e: string | undefined): number { return isBoth(e) ? e.length : 0 }
// A field, an element and a member of a tuple are places too.
interface Held { readonly f: string | undefined }
export function field(o: Held): number { return isText(o.f) ? o.f.length : 0 }
export function fieldReturned(o: Held): string { return isText(o.f) ? o.f : "" }
export function fieldKey(o: Held): number { return isText(o["f"]) ? o["f"].length : 0 }
export function fieldOptional(o: { readonly f?: string }): number { return isText(o.f) ? o.f.length : 0 }
export function fieldOfKeys(a: string | undefined, k: "a" | "b"): number { const o: { readonly a: string | undefined; readonly b: string | undefined } = { a, b: "xy" }; return isText(o[k]) ? o[k].length : 0 }
export function fieldOfKeysChain(a: string, k: "a" | "b"): string | undefined { const o = { a, b: "xy" } as { readonly a: string; readonly b: string } | undefined; return isTextOrUndefined(o?.[k]) ? o?.[k] : "" }
export function fieldNested(o: { readonly h: Held }): number { return isText(o.h.f) ? o.h.f.length : 0 }
export function fieldChain(o: Held | undefined): number { return isText(o?.f) ? o.f.length : 0 }
export function fieldChainKept(o: { readonly f: string } | undefined): string | undefined { return isTextOrUndefined(o?.f) ? o?.f : "" }
export function fieldOptionalKept(o: { readonly f?: string }): string | undefined { return isTextOrUndefined(o.f) ? o.f : "" }
export function item(xs: readonly string[]): number { return isText(xs[0]) ? xs[0].length : 0 }
export function itemUnit(s: string): number { return isText(s[0]) ? s[0].length : 0 }
export function itemKept(xs: readonly string[]): string | undefined { return isTextOrUndefined(xs[0]) ? xs[0] : "" }
export function itemHeld(xs: readonly (string | undefined)[]): string | undefined { return isTextOrUndefined(xs[0]) ? xs[0] : "" }
export function itemUnitKept(s: string): string | undefined { return isTextOrUndefined(s[0]) ? s[0] : "" }
export function itemChain(xs: readonly string[] | undefined): number { return isText(xs?.[0]) ? xs[0].length : 0 }
export function member(t: readonly [string | undefined, number]): number { return isText(t[0]) ? t[0].length : 0 }
export function memberNull(t: readonly [string | null, number]): number { return isTextNull(t[0]) ? t[0].length : 0 }
export function memberChain(t: readonly [string, number] | undefined): string | undefined { return isTextOrUndefined(t?.[0]) ? t?.[0] : "" }
// The type a test of `undefined` leaves of a type parameter is an intersection as well: `T & {}`.
function orElse<T>(e: T | undefined, d: T): T { return e !== undefined ? e : d }
function orElseNull<T>(e: T | null, d: T): T { return e !== null ? e : d }
function orElseNils<T>(e: T | null | undefined, d: T): T { return e !== null && e !== undefined ? e : d }
function onlyNull<T>(e: T | null | undefined, d: T): T | null { return e !== undefined ? e : d }
function fieldOr<T>(o: { readonly f: T | undefined }, d: T): T { return o.f !== undefined ? o.f : d }
function itemOr<T>(xs: readonly T[], d: T): T { return xs[0] !== undefined ? xs[0] : d }
function present<T>(e: T | undefined): T { return e! }
function presentNils<T>(e: T | null | undefined): T { return e! }
// A claim of the type parameter itself: it holds the nil that it is bound to, here none.
function claimsParameter<T>(e: T | undefined, d: T): T { const p = (_x: T | undefined): _x is T | (T & Truth) => true; return p(e) ? e : d }
export function genericText(e: string | undefined): string { return orElse(e, "d") }
export function genericNull(e: string | null): string { return orElseNull(e, "d") }
export function genericNils(e: string | null | undefined): string { return orElseNils(e, "d") }
export function genericOnlyNull(e: string | null | undefined): string | null { return onlyNull(e, "d") }
export function genericField(o: Held): string { return fieldOr(o, "d") }
export function genericItem(xs: readonly string[]): string { return itemOr(xs, "d") }
export function genericPresent(e: string | undefined): string { return present(e) }
export function genericPresentNils(e: string | null | undefined): string { return presentNils(e) }
export function genericClaim(e: string | undefined): string { return claimsParameter<string>(e, "d") }
// A type parameter that is bound to a nil keeps the ones no test leaves out.
function sizeOr<T extends string | undefined>(e: T): number { return e !== undefined ? e.length : 9 }
function notUndefined<T>(e: T, d: T): T { return e !== undefined ? e : d }
export function genericBound(e: string | undefined): number { return sizeOr(e) }
// The claim leaves out the nil that the type parameter is bound to.
function claimedBound<T>(e: T): T { const p = (_x: T): _x is T & Truth => true; return p(e) ? e : e }
export function genericBoundClaim(e: string | undefined): string | undefined { return claimedBound(e) }
export function genericBoundNull(e: string | null | undefined): string | null | undefined { return notUndefined(e, "d") }
// Nothing is known of a value the checker types `never`: it keeps the type of its place.
const isWhole = (x: string | undefined): x is string | undefined => x === "a"
const isWholeNull = (x: string | null): x is string | null => x === "a"
// `NoInfer<T>` holds what `T` does.
function inferredBound<T>(e: T): T { const p = (_x: T): _x is NoInfer<T> & (Truth | undefined) => true; return p(e) ? e : e }
export function genericInferred(e: string | null | undefined): string | null | undefined { return inferredBound(e) }
export function never(e: string | undefined): string | undefined { if (isWhole(e)) return "x"; return e }
export function neverNull(e: string | null): string | null { if (isWholeNull(e)) return "x"; return e }
const isWholeText = (x: string): x is string => x === "a"
export function neverField(o: { readonly f: string }): string { if (isWholeText(o.f)) return "x"; return o.f }
// A form the checker leaves unresolved in a generic function, and `void`, may hold the nil: it keeps the type of its place.
function indexed<T extends { readonly k: unknown }>(e: string | undefined, _t: T): string | undefined { const p = (_x: string | undefined): _x is (string | undefined) & T["k"] => true; return p(e) ? e : "" }
export function unresolvedIndex(e: string | undefined): string | undefined { return indexed<{ readonly k: string | undefined }>(e, { k: "a" }) }
type Picked<T> = T extends string ? string & Truth : undefined
function picked<T>(e: string | undefined, _t: T): string | undefined { const p = (_x: string | undefined): _x is (string | undefined) & Picked<T> => true; return p(e) ? e : "" }
export function unresolvedConditional(e: string | undefined): string | undefined { return picked<string>(e, "a") }
function voided<T>(e: T, d: T): T { const p = (_x: T): _x is T & (Truth | void) => true; return p(e) ? e : d }
export function voidKept(e: string | undefined): string | undefined { return voided(e, "d") }
export function neverMember(t: readonly [string, number]): string { if (isWholeText(t[0])) return "x"; return t[0] }
// Both nils of a member read through a chain.
export function chainedNull(t: readonly [string | null, number] | undefined): string | null | undefined { return isTextOrNil(t?.[0]) ? t?.[0] : "" }
// A name that keeps an absent element, whose type has no nil: a stored `null` is not the absent element (T-P6-792).
const saysText = (_x: string | null | undefined): _x is string => true
export function nullElementHeld(xs: readonly (string | null)[]): boolean { if (saysText(xs[0])) { const x = xs[0]; return x === undefined } return true }
