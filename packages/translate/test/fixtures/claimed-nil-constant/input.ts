// T-P6-180: module constants whose initialiser casts a union to a member, or reads a value a written type predicate claims is
// a nil. `lied…`: the emission fails, so the constant is refused. `true…`: it is emitted with Node's value.

export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c" }
type A = Extract<Shape, { k: "a" }>
export type Text = string | number | boolean
const a: Shape = { k: "a", n: 1 }
const b: Shape = { k: "b", s: "x" }

// A cast to one variant.
function castA(u: Shape): A { return u as A }
function castRead(u: Shape): number { return (u as A).n }
function castMaybe(u: Shape | undefined): A { return u as A }
function castElement(us: readonly Shape[]): number { return (us[0] as A).n }
function castPresent(u: Shape | undefined): Shape { return u! }
function castWhole(u: Shape): Shape { return u as Shape }
export const liedCastA = castA(b)
export const trueCastA = castA(a)
export const liedCastRead = castRead(b)
export const trueCastRead = castRead(a)
export const liedCastMaybe = castMaybe(b)
export const trueCastMaybe = castMaybe(a)
export const liedCastElement = castElement([b])
export const trueCastElement = castElement([a])
export const trueCastPresent = castPresent(b)
export const trueCastWhole = castWhole(b)
/** A record of its own that spells the variant out. */
export interface Spelled { readonly k: "a"; readonly n: number }
function castSpelled(u: Shape): Spelled { return u as Spelled }
export const liedCastSpelled = castSpelled(b)
export const trueCastSpelled = castSpelled(a)
/** Told apart by a boolean. */
export type Flag = { readonly ok: true; readonly n: number } | { readonly ok: false; readonly s: string }
function castOk(u: Flag): number { return (u as Extract<Flag, { ok: true }>).n }
export const liedCastOk = castOk({ ok: false, s: "x" })
export const trueCastOk = castOk({ ok: true, n: 1 })
/** A member two unions share, each told apart by a field of its own. */
export type ByKind = { readonly kind: "p"; readonly role: "x"; readonly n: number } | { readonly kind: "q"; readonly role: "x"; readonly s: string }
type Shared = Extract<ByKind, { kind: "p" }>
export type ByRole = Shared | { readonly kind: "p"; readonly role: "y"; readonly s: string }
function castShared(u: ByRole): number { return (u as Shared).n }
function castSharedKind(u: ByKind): number { return (u as Shared).n }
export const liedCastShared = castShared({ kind: "p", role: "y", s: "x" })
export const trueCastShared = castShared({ kind: "p", role: "x", n: 1 })
export const liedCastSharedKind = castSharedKind({ kind: "q", role: "x", s: "x" })
export const trueCastSharedKind = castSharedKind({ kind: "p", role: "x", n: 1 })

// A cast to one kind, or to some.
function castStr(x: Text): string { return x as string }
function castNum(x: Text | null): number { return x as number }
function castSome(x: Text): string | number { return x as string | number }
function castWiden(x: string | number): Text { return x as Text }
function castMember(x: string): Text { return x as Text }
export const liedCastStr = castStr(1)
export const trueCastStr = castStr("x")
export const liedCastNum = castNum("x")
export const trueCastNum = castNum(2)
export const liedCastSome = castSome(true)
export const trueCastSome = castSome(1)
export const trueCastWiden = castWiden(1)
export const trueCastMember = castMember("x")


// A claim to the nil of an option: checked where the value lands at the nil itself, or at another option.
const isNull = (x: string | null): x is null => x !== ""
const isUndef = (x: string | undefined): x is undefined => x !== ""
const isNullOf = (x: string | null | undefined): x is null => (x ?? "q") !== ""
const isUndefOf = (x: string | null | undefined): x is undefined => (x ?? "q") !== ""
function nil(x: string | null): null { return isNull(x) ? x : null }
function nilIf(x: string | null): null { if (isNull(x)) return x; return null }
function nilUndef(x: string | undefined): undefined { return isUndef(x) ? x : undefined }
function nilLet(x: string | null): boolean { if (isNull(x)) { const y: null = x; return y === null } return false }
function nilWider(x: string | null): string | null | undefined { if (isNull(x)) return x; return undefined }
function nilNullOf(x: string | null | undefined): null { return isNullOf(x) ? x : null }
function nilUndefOf(x: string | null | undefined): undefined { return isUndefOf(x) ? x : undefined }
export const liedNil = nil("q")
export const trueNil = nil(null)
export const liedNilIf = nilIf("q")
export const trueNilIf = nilIf(null)
export const liedNilUndef = nilUndef("q")
export const trueNilUndef = nilUndef(undefined)
export const liedNilLet = nilLet("q")
export const trueNilLet = nilLet(null)
export const liedNilWider = nilWider("q")
export const trueNilWider = nilWider(null)
export const liedNilNullOf = nilNullOf("q")
export const liedNilNullOfUndef = nilNullOf(undefined)
export const trueNilNullOf = nilNullOf(null)
export const liedNilUndefOf = nilUndefOf("q")
export const liedNilUndefOfNull = nilUndefOf(null)
export const trueNilUndefOf = nilUndefOf(undefined)

// Where the value lands at the option its place holds, the option is passed on: nothing is checked.
export interface Box { readonly v: string | null }
const id = (x: string | null): string | null => x
const text: string | null = id("q")
function landReturn(x: string | null): string | null { if (isNull(x)) return x; return "none" }
function landCond(x: string | null): string | null { return isNull(x) ? x : "none" }
function landLet(x: string | null): string | null { if (isNull(x)) { const y: string | null = x; return y } return "none" }
function landLambda(x: string | null): readonly (string | null)[] { return isNull(x) ? [1].map((n): string | null => { if (n > 0) return x; return "none" }) : [] }
function landArgument(x: string | null): string | null { return isNull(x) ? id(x) : "none" }
function landNullOf(x: string | null | undefined): string | null | undefined { if (isNullOf(x)) return x; return "none" }
function landNullish(x: string | null, y: string | null): string | null { return isNull(x) ? x ?? y : "none" }
function landConstant(): string | null { return isNull(text) ? text : "none" }
export const trueLandReturn = landReturn("q")
export const trueLandCond = landCond("q")
export const trueLandLet = landLet("q")
export const trueLandLambda = landLambda("q")
export const trueLandArgument = landArgument("q")
export const trueLandNullOf = landNullOf("q")
export const trueLandNullOfUndef = landNullOf(undefined)
export const trueLandNullish = landNullish("q", "r")
export const trueLandConstant = landConstant()
/** A literal has the type its members are narrowed to: they land at the nil itself. */
function slotNil(x: string | null): Box { if (isNull(x)) return { v: x }; return { v: "none" } }
export const liedSlotNil = slotNil("q")
export const trueSlotNil = slotNil(null)
function itemNil(x: string | null): readonly (string | null)[] { if (isNull(x)) return [x]; return [] }
export const liedItemNil = itemNil("q")
export const trueItemNil = itemNil(null)
/** In the initialiser itself. */
export const trueLandHere: string | null = isNull(text) ? text : "none"
export const liedHere: null = isNull(text) ? text : null

// Only tested, a value claimed a nil is checked too (T-P6-179, T-P6-191).
function heldTest(x: string | null): number { if (isNull(x)) { return x ? 1 : 2 } return 0 }
function heldNot(x: string | null): boolean { return isNull(x) ? !x : false }
function heldIs(x: string | null): boolean { return isNull(x) ? x === null : false }
function heldIsUndef(x: string | undefined): boolean { return isUndef(x) ? x === undefined : false }
function heldTypeof(x: string | null): boolean { return isNull(x) ? typeof x === "string" : false }
const isNullPair = (x: string | number | null): x is null => x !== ""
const maybePair = (x: Text | null): x is string | number | null => x !== true
/** Tested where it is held, an operand of `||` lands nowhere, though its flow site is the option its place holds. */
function heldOr(y: Text | null, x: string | number | null): number { if (maybePair(y) && isNullPair(x)) { if (y || x) return 1 } return 0 }
export const liedHeldOr = heldOr(null, 1)
export const trueHeldOr = heldOr(1, null)
export const liedHeldTest = heldTest("q")
export const trueHeldTest = heldTest(null)
export const liedHeldNot = heldNot("q")
export const trueHeldNot = heldNot(null)
export const liedHeldIs = heldIs("q")
export const trueHeldIs = heldIs(null)
export const liedHeldIsUndef = heldIsUndef("q")
export const trueHeldIsUndef = heldIsUndef(undefined)
export const liedHeldTypeof = heldTypeof("q")
export const trueHeldTypeof = heldTypeof(null)
/** A claim to a literal is not checked: the value itself is tested. */
function heldEmpty(x: string): number { const isEmpty = (y: string): y is "" => y !== "k"; return isEmpty(x) ? (x ? 1 : 2) : 0 }
export const trueHeldEmpty = heldEmpty("q")
function shown(x: string | null): string { return isNull(x) ? `${x}!` : "none" }
export const liedShown = shown("q")
export const trueShown = shown(null)

// The other places: a constant, a field, a tuple member, an array element, a unit of a string.
type Held = { readonly v: string | null; readonly o?: string }
function fieldNil(h: Held): null { return isNull(h.v) ? h.v : null }
function fieldLand(h: Held): string | null { return isNull(h.v) ? h.v : "none" }
function optionalNil(h: Held): undefined { return isUndef(h.o) ? h.o : undefined }
function memberNil(t: readonly [string | null, number]): null { return isNull(t[0]) ? t[0] : null }
function memberLand(t: readonly [string | null, number]): string | null { return isNull(t[0]) ? t[0] : "none" }
function elementNil(xs: readonly string[]): undefined { return isUndef(xs[0]) ? xs[0] : undefined }
function unitNil(s: string): undefined { return isUndef(s[0]) ? s[0] : undefined }
function chainNil(h: Held | undefined): undefined { return isUndef(h?.o) ? h?.o : undefined }
export const liedFieldNil = fieldNil({ v: "q" })
export const trueFieldNil = fieldNil({ v: null })
export const trueFieldLand = fieldLand({ v: "q" })
export const liedOptionalNil = optionalNil({ v: null, o: "q" })
export const trueOptionalNil = optionalNil({ v: null })
export const liedMemberNil = memberNil(["q", 1])
export const trueMemberNil = memberNil([null, 1])
export const trueMemberLand = memberLand(["q", 1])
export const liedElementNil = elementNil(["q"])
export const trueElementNil = elementNil([])
export const liedUnitNil = unitNil("q")
export const trueUnitNil = unitNil("")
export const liedChainNil = chainNil({ v: null, o: "q" })
export const trueChainNil = chainNil(undefined)
/** A place declared at the nil has nothing to check. */
function plainNil(x: null): null { return x }
export const truePlainNil = plainNil(null)
// An operand of `??` and `===`, a statement, an assignment.
function nullishChain(x: string | null, y: string | null): string | null { return isNull(x) ? x ?? x ?? y : "none" }
function nullishNil(x: string | null): null { return isNull(x) ? x ?? x : null }
function sameOption(x: string | null, y: string | null): boolean { return isNull(x) ? x === y : false }
function sameNil(x: string | null, y: string | null): boolean { return isNull(x) && isNull(y) ? x === y : false }
function statement(x: string | null): number { if (isNull(x)) { x; return 1 } return 0 }
function kindOf(x: string | null): string { return isNull(x) ? typeof x : "none" }
function assigned(x: string | null): string | null { let y: string | null = "none"; if (isNull(x)) { y = x } return y }
export const liedNullishChain = nullishChain("q", "r")
export const trueNullishChain = nullishChain(null, "r")
export const liedNullishNil = nullishNil("q")
export const trueNullishNil = nullishNil(null)
export const liedSameOption = sameOption("q", "q")
export const trueSameOption = sameOption(null, "q")
export const liedSameNil = sameNil("q", "r")
export const trueSameNil = sameNil(null, null)
export const liedStatement = statement("q")
export const trueStatement = statement(null)
export const liedKindOf = kindOf("q")
export const trueKindOf = kindOf(null)
export const trueAssigned = assigned("q")
