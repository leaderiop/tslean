/** T-P6-172: module constants whose initialiser reads a value a written type predicate narrowed. Where the predicate is
 * false of the value the emission narrows it to something it is not, so Lean rejects the `rfl` of the constant: the reference
 * run (`model-run.ts`) refuses it, and the module still elaborates. A constant named `lied…` is such a one. */
export type Shape = { readonly k: "a"; readonly n: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c"; readonly n: number }
type A = Extract<Shape, { k: "a" }>
type NotB = Extract<Shape, { k: "a" | "c" }>
type Text = string | number | boolean
interface Held { readonly shape: Shape; readonly text: Text }
interface Maybe { readonly shape?: Shape; readonly text?: Text }
interface Nils { readonly shape: Shape | null | undefined; readonly text: string | null }
type Pair = readonly [Shape, Text]
type Pairs = readonly [Shape | undefined, Text | null]

// Each claims by the value, so one predicate is true of some values and false of others.
const isA = (u: Shape): u is A => u.k !== "c"
const isRest = (u: Shape): u is NotB => u.k !== "c"
const isStr = (x: Text): x is string => x !== true
const isStrNum = (x: Text): x is string | number => x !== 0

const a: Shape = { k: "a", n: 1 }
const b: Shape = { k: "b", s: "x" }
const c: Shape = { k: "c", n: 3 }

// A local.
function one(u: Shape): A | null { return isA(u) ? u : null }
function oneOf(u: Shape): number { return isA(u) ? u.n : 0 }
function some(u: Shape): NotB | null { return isRest(u) ? u : null }
function whole(u: Shape): Shape | null { return isA(u) ? u : null }
function kind(x: Text): string | null { return isStr(x) ? x : null }
function kinds(x: Text): string | number | null { return isStrNum(x) ? x : null }
function length(x: Text): number { return isStr(x) ? x.length : 0 }
function kept(us: readonly Shape[]): number { const u = us[0]; return u !== undefined && isA(u) ? u.n : 0 }
function each(us: readonly Shape[]): number { let t = 0; for (const u of us) { if (isA(u)) t += u.n } return t }
function eachOption(us: readonly (Shape | undefined)[]): number { let t = 0; for (const u of us) { if (u !== undefined && isA(u)) t += u.n } return t }
function mapped(us: readonly Shape[]): number[] { return us.map((u) => (isA(u) ? u.n : 0)) }
function constant(): number { return isA(b) ? b.n : 0 }
function constantTrue(): number { return isA(a) ? a.n : 0 }
function constantTag(): string { return isA(b) ? b.k : "none" }
/** Narrowed, then tested: the value is read at the type claimed first. */
function kindTested(x: Text): boolean { return isStrNum(x) ? typeof x === "number" : false }
function presentCompared(u: Shape): boolean { return isA(u) ? u === undefined : false }
function eachSet(xs: ReadonlySet<string>): number { let t = 0; for (const x of xs) t += x.length; return t }
export const trueEachSet = eachSet(new Set(["ab"]))
export const trueConstantTag = constantTag()
export const trueKindTested = kindTested(1)
export const truePresentCompared = presentCompared(a)
export const liedKindTested = kindTested(false)
export const liedPresentCompared = presentCompared(b)
export const trueOne = one(a)
export const trueOneNone = one(c)
export const trueOneOf = oneOf(a)
export const trueSome = some(a)
export const trueSomeNone = some(c)
export const trueWhole = whole(a)
export const trueKind = kind("ab")
export const trueKindNone = kind(true)
export const trueKinds = kinds("ab")
export const trueKindsNumber = kinds(1)
export const trueLength = length("ab")
export const trueKept = kept([a])
export const trueEach = each([a, c, a])
export const trueEachOption = eachOption([a, undefined, c])
export const trueMapped = mapped([a, c])
export const trueConstant = constantTrue()
export const liedOne = one(b)
export const liedOneOf = oneOf(b)
export const liedSome = some(b)
export const liedWhole = whole(b)
export const liedKind = kind(1)
export const liedKinds = kinds(false)
export const liedLength = length(1)
export const liedKept = kept([b])
export const liedEach = each([a, b])
export const liedEachOption = eachOption([a, b])
export const liedMapped = mapped([a, b])
export const liedConstant = constant()

// A field.
function field(h: Held): A | null { return isA(h.shape) ? h.shape : null }
function fieldOf(h: Held): number { return isA(h.shape) ? h.shape.n : 0 }
function fieldSome(h: Held): NotB | null { return isRest(h.shape) ? h.shape : null }
function fieldKind(h: Held): number { return isStr(h.text) ? h.text.length : 0 }
function fieldKinds(h: Held): string | number | null { return isStrNum(h.text) ? h.text : null }
function fieldMaybe(h: Maybe): A | null { return h.shape !== undefined && isA(h.shape) ? h.shape : null }
function fieldMaybeKind(h: Maybe): number { return h.text !== undefined && isStr(h.text) ? h.text.length : 0 }
function fieldNils(h: Nils): A | null { return h.shape !== undefined && h.shape !== null && isA(h.shape) ? h.shape : null }
export const trueField = field({ shape: a, text: "" })
export const trueFieldNone = field({ shape: c, text: "" })
export const trueFieldOf = fieldOf({ shape: a, text: "" })
export const trueFieldSome = fieldSome({ shape: a, text: "" })
export const trueFieldKind = fieldKind({ shape: a, text: "abc" })
export const trueFieldKinds = fieldKinds({ shape: a, text: 7 })
export const trueFieldMaybe = fieldMaybe({ shape: a })
export const trueFieldMaybeNone = fieldMaybe({})
export const trueFieldMaybeKind = fieldMaybeKind({ text: "abc" })
export const trueFieldNils = fieldNils({ shape: a, text: null })
export const trueFieldNilsNone = fieldNils({ shape: null, text: null })
export const liedField = field({ shape: b, text: "" })
export const liedFieldOf = fieldOf({ shape: b, text: "" })
export const liedFieldSome = fieldSome({ shape: b, text: "" })
export const liedFieldKind = fieldKind({ shape: a, text: 1 })
export const liedFieldKinds = fieldKinds({ shape: a, text: true })
export const liedFieldMaybe = fieldMaybe({ shape: b })
export const liedFieldMaybeKind = fieldMaybeKind({ text: 1 })
export const liedFieldNils = fieldNils({ shape: b, text: null })

// A member of a tuple, of a value at its declared type (T-P6-166 has the tuple literal of a narrowed one).
function pair(u: Shape, x: Text): Pair { return [u, x] }
function pairs(u: Shape | undefined, x: Text | null): Pairs { return [u, x] }
function member(t: Pair): A | null { return isA(t[0]) ? t[0] : null }
function memberSome(t: Pair): NotB | null { return isRest(t[0]) ? t[0] : null }
function memberKind(t: Pair): number { return isStr(t[1]) ? t[1].length : 0 }
function memberKinds(t: Pair): string | number | null { return isStrNum(t[1]) ? t[1] : null }
function memberMaybe(t: Pairs): A | null { return t[0] !== undefined && isA(t[0]) ? t[0] : null }
function memberMaybeKind(t: Pairs): number { return t[1] !== null && isStr(t[1]) ? t[1].length : 0 }
export const trueMember = member(pair(a, "ab"))
export const trueMemberNone = member(pair(c, "ab"))
export const trueMemberSome = memberSome(pair(a, "ab"))
export const trueMemberKind = memberKind(pair(a, "ab"))
export const trueMemberKinds = memberKinds(pair(a, 1))
export const trueMemberMaybe = memberMaybe(pairs(a, null))
export const trueMemberMaybeNone = memberMaybe(pairs(undefined, null))
export const trueMemberMaybeKind = memberMaybeKind(pairs(a, "ab"))
export const liedMember = member(pair(b, "ab"))
export const liedMemberSome = memberSome(pair(b, "ab"))
export const liedMemberKind = memberKind(pair(a, 1))
export const liedMemberKinds = memberKinds(pair(a, true))
export const liedMemberMaybe = memberMaybe(pairs(b, null))
export const liedMemberMaybeKind = memberMaybeKind(pairs(a, 1))

// An element of an array.
function element(us: readonly Shape[]): A | null { return us[0] !== undefined && isA(us[0]) ? us[0] : null }
function elementOf(us: readonly Shape[]): number { return us[0] !== undefined && isA(us[0]) ? us[0].n : 0 }
function elementSome(us: readonly Shape[]): NotB | null { return us[0] !== undefined && isRest(us[0]) ? us[0] : null }
function elementKind(xs: readonly Text[]): number { return xs[0] !== undefined && isStr(xs[0]) ? xs[0].length : 0 }
function elementKinds(xs: readonly Text[]): string | number | null { return xs[0] !== undefined && isStrNum(xs[0]) ? xs[0] : null }
function elementLet(us: readonly Shape[]): number { if (us[0] === undefined || !isA(us[0])) return 0; const u = us[0]; return u.n }
/** A claim that the element is there: the local keeps the option the read returns. */
const isShape = (u: Shape | undefined): u is Shape => u?.k !== "c"
function elementLetAbsent(us: readonly Shape[]): number { if (!isShape(us[0])) return 0; const u = us[0]; return u === undefined ? 1 : 2 }
export const trueElementLetAbsent = elementLetAbsent([])
function elementLetOption(us: readonly (Shape | undefined)[]): number { if (!isShape(us[0])) return 0; const u = us[0]; return u === undefined ? 1 : 2 }
export const trueElementLetOption = elementLetOption([undefined])
export const trueElement = element([a])
export const trueElementNone = element([])
export const trueElementOf = elementOf([a])
export const trueElementSome = elementSome([a])
export const trueElementKind = elementKind(["ab"])
export const trueElementKinds = elementKinds([1])
export const trueElementLet = elementLet([a])
export const liedElement = element([b])
export const liedElementOf = elementOf([b])
export const liedElementSome = elementSome([b])
export const liedElementKind = elementKind([1])
export const liedElementKinds = elementKinds([true])
export const liedElementLet = elementLet([b])

// A value that may be absent, narrowed and still an option.
const maybeA = (u: Shape | undefined): u is A | undefined => u?.k !== "c"
const maybeStr = (x: Text | null): x is string | null => x !== true
const maybeStrNum = (x: Text | null): x is string | number | null => x !== 1
const notNull = (u: Shape | null | undefined): u is Shape | undefined => u !== undefined
function option(u: Shape | undefined): A | undefined { return maybeA(u) ? u : undefined }
function optionKind(x: Text | null): string | null { return maybeStr(x) ? x : null }
function optionNils(u: Shape | null | undefined): Shape | undefined { return notNull(u) ? u : undefined }
/** Read where it is held: the emission tests the option of the whole union, which narrows nothing. */
function optionTested(x: Text | null): boolean { return maybeStr(x) ? (x ? true : false) : false }
function optionBothTested(x: Text | null, y: Text | null): boolean { return maybeStr(x) && maybeStr(y) ? (x || y ? true : false) : false }
function optionNegated(x: Text | null): boolean { return maybeStr(x) ? !x : false }
function optionIf(u: Shape | undefined): number { if (maybeA(u)) { if (u) return 1 } return 0 }
function optionNil(u: Shape | undefined): boolean { return maybeA(u) ? u === undefined : false }
function optionNilField(h: Maybe): boolean { return maybeA(h.shape) ? h.shape === undefined : false }
function optionTypeof(x: Text | null): boolean { return maybeStrNum(x) ? typeof x === "string" : false }
function presentNil(u: Shape | undefined): boolean { return u !== undefined && isA(u) ? u === undefined : false }
function optionAnd(u: Shape | undefined, n: boolean): number { if (maybeA(u)) { if (u && n) return 1 } return 0 }
/** A `&&` / `||` whose value has no emission (`u && n`, `u || w`) tests each operand where it is held; one whose value has one
 * (`n && u`, `w || u`, `u || v`, `u || n`) narrows its operands. */
function optionAndTwice(u: Shape | undefined, n: boolean): number { if (maybeA(u)) { if (u && n && n) return 1 } return 0 }
function optionAndText(u: Shape | undefined, x: Text): number { if (maybeA(u)) { if (u && x) return 1 } return 0 }
function optionAndSwapped(u: Shape | undefined, n: boolean): number { if (maybeA(u)) { if (n && u) return 1 } return 0 }
function optionOr(u: Shape | undefined, w: Shape | undefined): number { if (maybeA(u)) { if (u || w) return 1 } return 0 }
function optionOrSwapped(u: Shape | undefined, w: Shape | undefined): number { if (maybeA(u)) { if (w || u) return 1 } return 0 }
function optionOrSame(u: Shape | undefined, v: Shape | undefined): number { if (maybeA(u) && maybeA(v)) { if (u || v) return 1 } return 0 }
function optionOrFlag(u: Shape | undefined, n: boolean): number { if (maybeA(u)) { if (u || n) return 1 } return 0 }
const maybeText = (x: Text | undefined): x is string | undefined => x !== true
const held: Text | null = 1 as Text | null
function optionElement(xs: readonly Text[]): boolean { return maybeText(xs[0]) ? (xs[0] ? true : false) : false }
function optionMember(t: Pairs): boolean { return maybeStr(t[1]) ? (t[1] ? true : false) : false }
function optionConstant(): boolean { return maybeStr(held) ? (held ? true : false) : false }
function optionRight(n: boolean, x: Text | null): boolean { return maybeStr(x) ? (n || x ? true : false) : false }
function optionNull(x: Text | null): boolean { return x !== null && isStr(x) ? x === null : false }
function optionCompared(x: Text | null): boolean { return maybeStr(x) ? x === "a" : false }
function optionValue(x: Text | null, y: Text | null): string | null { return maybeStr(x) && maybeStr(y) ? x || y : null }
function optionNullish(x: Text | null, y: Text | null): number { if (maybeStr(x) && maybeStr(y)) { if (x ?? y) return 1 } return 0 }
/** A false claim to a nil, passed on where it lands: the option is the one the place holds. */
const isNull = (x: Text | null): x is null => x !== "a"
function nilPassed(x: Text | null): Text | null { if (isNull(x)) return x; return "no" }
export const trueOptionElement = optionElement([1])
export const trueOptionMember = optionMember(pairs(a, 1))
export const trueOptionConstant = optionConstant()
export const trueOptionRight = optionRight(false, 1)
export const trueOptionNull = optionNull(1)
export const trueOptionCompared = optionCompared("a")
export const trueOptionValue = optionValue("a", null)
export const trueOptionNullish = optionNullish("a", null)
export const trueNilPassed = nilPassed(1)
export const liedOptionCompared = optionCompared(1)
export const liedOptionValue = optionValue(1, null)
export const liedOptionNullish = optionNullish(1, null)
export const trueOption = option(a)
export const trueOptionNone = option(undefined)
export const trueOptionKind = optionKind("ab")
export const trueOptionKindNone = optionKind(null)
export const trueOptionNils = optionNils(b)
export const trueOptionTested = optionTested(1)
export const trueOptionBothTested = optionBothTested(0, 1)
export const trueOptionNegated = optionNegated(0)
export const trueOptionIf = optionIf(b)
export const trueOptionNil = optionNil(b)
export const trueOptionNilField = optionNilField({ shape: b })
export const trueOptionTypeof = optionTypeof(true)
export const truePresentNil = presentNil(b)
export const trueOptionAnd = optionAnd(b, true)
export const trueOptionAndTwice = optionAndTwice(b, true)
export const trueOptionAndText = optionAndText(b, 1)
export const trueOptionAndSwapped = optionAndSwapped(a, true)
export const trueOptionOr = optionOr(b, undefined)
export const trueOptionOrSwapped = optionOrSwapped(a, undefined)
export const liedOptionOrSwapped = optionOrSwapped(b, undefined)
export const trueOptionOrSame = optionOrSame(a, undefined)
export const trueOptionOrFlag = optionOrFlag(a, false)
export const liedOptionAndSwapped = optionAndSwapped(b, true)
export const liedOptionOrSame = optionOrSame(b, undefined)
export const liedOptionOrFlag = optionOrFlag(b, false)
export const liedOption = option(b)
export const liedOptionKind = optionKind(1)
export const liedOptionNils = optionNils(null)

/** The left operand of an `&&` / `||` whose value has an emission is held in the Lean type of the result, or is converted to it;
 * then the value narrows its operands. Any other pair is tested operand by operand, where each is held. */
const maybeNilsA = (u: Shape | null | undefined): u is A | null | undefined => u?.k !== "c"
/** An intersection with a record the union does not hold has no emission as a value. */
const maybeMarked = (u: Shape | undefined): u is (A & { readonly mark: number }) | undefined => u?.k !== "c"
/** Nor has a record of the variant's tag with another field type or optionality; one of the variant's own fields has one. */
export type Wide = { readonly k: "a"; readonly n: number; readonly x: string | number; readonly m?: number } | { readonly k: "b"; readonly s: string } | { readonly k: "c" }
interface Spelled { readonly x: string | number; readonly m?: number; readonly n: 1; readonly k: "a" }
interface Typed { readonly k: "a"; readonly n: 1; readonly x: string; readonly m?: number }
interface Present { readonly k: "a"; readonly n: 1; readonly x: string | number; readonly m: number }
const isSpelled = (u: Wide | undefined): u is Spelled | undefined => u?.k !== "c"
const isTyped = (u: Wide | undefined): u is Typed | undefined => u?.k !== "c"
const isPresent = (u: Wide | undefined): u is Present | undefined => u?.k !== "c"
const wideA: Wide = { k: "a", n: 1, x: 2 }
const wideB: Wide = { k: "b", s: "x" }
function andNumberTested(m: number, u: Shape | undefined): number { if (maybeA(u)) { if (m && u) return 1 } return 0 }
function notAndNumberTested(m: number, u: Shape | undefined): number { if (maybeA(u)) { if (!(m && u)) return 1 } return 0 }
function orNumberTested(m: number, u: Shape | undefined): number { if (maybeA(u)) { if (m || u) return 1 } return 0 }
function andStringTested(t: string, u: Shape | undefined): number { if (maybeA(u)) { if (t && u) return 1 } return 0 }
function orStringTested(t: string, u: Shape | undefined): number { if (maybeA(u)) { if (t || u) return 1 } return 0 }
function andListTested(d: readonly number[], u: Shape | undefined): number { if (maybeA(u)) { if (d && u) return 1 } return 0 }
function andOptionTested(p: number | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (p && u) return 1 } return 0 }
function orOptionTested(p: number | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (p || u) return 1 } return 0 }
function optionOrTested(p: number | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (u || p) return 1 } return 0 }
function orNullTested(p: string | null, u: Shape | undefined): number { if (maybeA(u)) { if (p || u) return 1 } return 0 }
function orFlagOptionTested(p: boolean | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (p || u) return 1 } return 0 }
function orSameOptionTested(v: A | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (v || u) return 1 } return 0 }
function andSameOptionTested(v: A | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (u && v) return 1 } return 0 }
function orTextTested(x: Text, u: Shape | undefined): number { if (maybeA(u)) { if (x || u) return 1 } return 0 }
function andTextTested(x: Text, u: Shape | undefined): number { if (maybeA(u)) { if (x && u) return 1 } return 0 }
function orWholeTested(w: Shape, u: Shape | undefined): number { if (maybeA(u)) { if (u || w) return 1 } return 0 }
function claimedOrTested(x: Text, u: Shape | undefined): number { if (isStr(x) && maybeA(u)) { if (x || u) return 1 } return 0 }
function claimedAndTested(x: Text, u: Shape | undefined): number { if (isStr(x) && maybeA(u)) { if (x && u) return 1 } return 0 }
function orNilsTested(w: Shape | null | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (w || u) return 1 } return 0 }
function nilsOrTested(w: Shape | null | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (u || w) return 1 } return 0 }
function andNilsTested(w: Shape | null | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (w && u) return 1 } return 0 }
function nilsAndTested(v: A | null | undefined, u: Shape | undefined): number { if (maybeA(u)) { if (u && v) return 1 } return 0 }
function nilsOrNilsTested(w: Shape | null | undefined, u: Shape | null | undefined): number { if (maybeNilsA(u)) { if (w || u) return 1 } return 0 }
function nestedTested(m: number, n: boolean, u: Shape | undefined): number { if (maybeA(u)) { if (n && (m && u)) return 1 } return 0 }
function nestedOrTested(m: number, n: boolean, u: Shape | undefined): number { if (maybeA(u)) { if (n && (m || u)) return 1 } return 0 }
function nullishOrTested(v: A | undefined, w: Shape | undefined, u: Shape | undefined): number { if (maybeA(u)) { if ((v ?? w) || u) return 1 } return 0 }
function nullishDeadTested(o: Shape | undefined, m: number, u: Shape | undefined): number { if (maybeA(o) && maybeMarked(u)) { if (o || (m ?? u)) return 1 } return 0 }
function nullishTextTested(o: Shape | undefined, m: number, x: Text | null): number { if (maybeA(o) && maybeStr(x)) { if (o || (m ?? x)) return 1 } return 0 }
function orHeldTextTested(x: Text | null, s: string | null): number { if (maybeStr(x)) { if (x || s) return 1 } return 0 }
function mergedMemberTested(v: Shape | undefined, u: Shape | undefined): number { if (maybeMarked(v) && maybeMarked(u)) { if (v || u) return 1 } return 0 }
function mergedMemberLeftTested(v: Shape | undefined, u: Shape | undefined): number { if (maybeA(v) && maybeMarked(u)) { if (v || u) return 1 } return 0 }
/** A constant that only the predicate says is part of no record, and the narrowed value is no value of the union either (T-P6-279). */
const maybeSaid = (u: Shape | undefined): u is { readonly k: "a"; readonly n: number; readonly m: "x" } | undefined => u?.k !== "c"
function saidMemberTested(u: Shape | undefined, n: boolean): number { if (maybeSaid(u)) { if (n && u) return 1 } return 0 }
export const trueSaidMemberTested = saidMemberTested(b, true)
function spelledMemberTested(v: Wide | undefined, u: Wide | undefined): number { if (isSpelled(v) && isSpelled(u)) { if (v || u) return 1 } return 0 }
function typedMemberTested(v: Wide | undefined, u: Wide | undefined): number { if (isTyped(v) && isTyped(u)) { if (v || u) return 1 } return 0 }
function presentMemberTested(v: Wide | undefined, u: Wide | undefined): number { if (isPresent(v) && isPresent(u)) { if (v || u) return 1 } return 0 }
export const trueAndNumberTested = andNumberTested(1, b)
export const trueNotAndNumberTested = notAndNumberTested(1, b)
export const liedOrNumberTested = orNumberTested(0, b)
export const trueOrNumberTested = orNumberTested(1, b)
export const trueAndStringTested = andStringTested("x", b)
export const liedOrStringTested = orStringTested("", b)
export const trueAndListTested = andListTested([1], b)
export const trueAndOptionTested = andOptionTested(1, b)
export const trueOrOptionTested = orOptionTested(0, b)
export const trueOptionOrTested = optionOrTested(0, b)
export const trueOrNullTested = orNullTested("", b)
export const trueOrFlagOptionTested = orFlagOptionTested(false, b)
export const liedOrSameOptionTested = orSameOptionTested(undefined, b)
export const liedAndSameOptionTested = andSameOptionTested(a, b)
export const trueOrTextTested = orTextTested(0, b)
export const trueAndTextTested = andTextTested(1, b)
export const trueOrWholeTested = orWholeTested(a, b)
export const liedClaimedOrTested = claimedOrTested("", b)
export const trueClaimedOrTested = claimedOrTested("", a)
export const trueClaimedAndTested = claimedAndTested("y", b)
export const liedOrNilsTested = orNilsTested(null, b)
export const trueNilsOrTested = nilsOrTested(null, b)
export const trueAndNilsTested = andNilsTested(a, b)
export const trueNilsAndTested = nilsAndTested(a, b)
export const trueNilsOrNilsTested = nilsOrNilsTested(null, b)
export const trueNestedTested = nestedTested(1, true, b)
export const liedNestedOrTested = nestedOrTested(0, true, b)
export const liedNullishOrTested = nullishOrTested(undefined, undefined, b)
export const trueNullishOrTested = nullishOrTested(undefined, b, b)
export const liedNullishDeadTested = nullishDeadTested(b, 0, b)
export const trueNullishDeadTested = nullishDeadTested(a, 0, b)
export const trueNullishTextTested = nullishTextTested(b, 0, null)
export const trueOrHeldTextTested = orHeldTextTested(1, null)
export const trueMergedMemberTested = mergedMemberTested(undefined, b)
export const trueMergedMemberLeftTested = mergedMemberLeftTested(b, b)
export const liedSpelledMemberTested = spelledMemberTested(undefined, wideB)
export const trueSpelledMemberTested = spelledMemberTested(undefined, wideA)
export const trueTypedMemberTested = typedMemberTested(undefined, wideB)
export const truePresentMemberTested = presentMemberTested(undefined, wideB)

// The tag of a narrowed value is the one it has: the claim is not checked (T-P6-145).
export type Tree = { readonly _tag: "Leaf"; readonly n: number } | { readonly _tag: "Node"; readonly d: number } | { readonly _tag: "Nil" }
type Leaf = Extract<Tree, { _tag: "Leaf" }>
const isLeaf = (t: Tree): t is Leaf => t._tag !== "Nil"
const isTree = (t: Tree): t is Extract<Tree, { _tag: "Leaf" | "Nil" }> => t._tag !== "Nil"
const node: Tree = { _tag: "Node", d: 2 }
function tag(u: Shape): string { return isA(u) ? u.k : "none" }
function tagSome(u: Shape): string { return isRest(u) ? u.k : "none" }
function tagField(h: Held): string { return isA(h.shape) ? h.shape.k : "none" }
function tagMember(t: Pair): string { return isA(t[0]) ? t[0].k : "none" }
function tagElement(us: readonly Shape[]): string { return us[0] !== undefined && isA(us[0]) ? us[0].k : "none" }
function tagEach(us: readonly Shape[]): string { let s = ""; for (const u of us) { if (isA(u)) s += u.k } return s }
function tagOption(u: Shape | undefined): string { return u !== undefined && isA(u) ? u.k : "none" }
function tagSwitched(u: Shape): number { if (!isRest(u)) return 0; switch (u.k) { case "a": return 1; case "c": return 2; default: return 3 } }
function tagTest(t: Tree): boolean { return isTree(t) ? t._tag === "Leaf" : false }
function tagTestOne(t: Tree): boolean { return isLeaf(t) ? t._tag === "Leaf" : false }
function tagTestField(h: { readonly t: Tree }): boolean { return isTree(h.t) ? h.t._tag === "Leaf" : false }
function tagRead(t: Tree): string { return isLeaf(t) ? t._tag : "none" }
/** Behind a `?.` the value is read, then its tag. */
function tagChained(u: Shape | undefined): string | undefined { return maybeA(u) ? u?.k : "none" }
export const trueTag = tag(b)
export const trueTagSome = tagSome(b)
export const trueTagField = tagField({ shape: b, text: "" })
export const trueTagMember = tagMember(pair(b, ""))
export const trueTagElement = tagElement([b])
export const trueTagEach = tagEach([a, b])
export const trueTagOption = tagOption(b)
export const trueTagSwitched = tagSwitched(b)
export const trueTagTest = tagTest(node)
export const trueTagTestOne = tagTestOne(node)
export const trueTagTestField = tagTestField({ t: node })
export const trueTagRead = tagRead(node)
export const trueTagChained = tagChained(a)
export const liedTagChained = tagChained(b)

// An intersection with a record the union does not hold: a field of the member is read on the variant claimed.
const isMarked = (u: Shape): u is A & { readonly mark: number } => u.k !== "c"
function marked(u: Shape): number { return isMarked(u) ? u.n : 0 }
function markedTag(u: Shape): string { return isMarked(u) ? u.k : "none" }
export const trueMarked = marked(a)
export const trueMarkedTag = markedTag(b)
export const liedMarked = marked(b)
/** The same of a union told apart by a boolean. */
export type Flag = { readonly ok: true; readonly n: number } | { readonly ok: false; readonly s: string }
const isMarkedOk = (u: Flag): u is Extract<Flag, { ok: true }> & { readonly mark: number } => (u.ok ? u.n : u.s.length) !== 0
function markedOk(u: Flag): number { return isMarkedOk(u) ? u.n : 0 }
export const trueMarkedOk = markedOk({ ok: true, n: 1 })
export const liedMarkedOk = markedOk({ ok: false, s: "x" })

// A union told apart by `kind` whose members hold a `_tag` of their own (T-P6-158): the field is read on the value narrowed.
type Kinded = { readonly kind: "p"; readonly _tag: "x" | "y" } | { readonly kind: "q"; readonly _tag: "x" | "z" }
const isP = (u: Kinded): u is Extract<Kinded, { kind: "p" }> => (u.kind === "p" ? u._tag : u._tag) !== "z"
function kinded(u: Kinded): boolean { return isP(u) ? u._tag === "x" : false }
export const trueKinded = kinded({ kind: "p", _tag: "x" })
export const liedKinded = kinded({ kind: "q", _tag: "x" })
