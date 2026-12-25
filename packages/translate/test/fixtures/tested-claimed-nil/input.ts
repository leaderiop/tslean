// T-P6-191: a value a written type predicate claims is a nil (or, below, a literal), then only tested: its truthiness, a
// comparison, its `typeof`. Each predicate answers `false` for one value ("", 0 or `true`) and claims the nil of every other,
// so it is false of a present value, and JavaScript's answer is then not the nil's.

export type Text = string | number | boolean
export interface Box { readonly v: string | null; readonly w: Text | null | undefined; readonly o?: string }

const isNull = (x: string | null): x is null => x !== ""
const isUndef = (x: string | undefined): x is undefined => x !== ""
const isNullOf = (x: string | null | undefined): x is null => (x ?? "q") !== ""
const isUndefOf = (x: string | null | undefined): x is undefined => (x ?? "q") !== ""
const isNullText = (x: Text | null): x is null => x !== true
const isNullTextOf = (x: Text | null | undefined): x is null => (x ?? "q") !== true
const isUndefTextOf = (x: Text | null | undefined): x is undefined => (x ?? "q") !== true
const isNullNum = (x: number | null): x is null => x !== 0
const positive = (n: number): number => { if (n < 0) throw new Error("negative"); return n }

// A local: its truthiness.
export function test(x: string | null): number { if (isNull(x)) { return x ? 1 : 2 } return 0 }
export function testIf(x: string | null): number { if (isNull(x)) { if (x) return 1; return 2 } return 0 }
export function testNot(x: string | null): boolean { return isNull(x) ? !x : false }
export function testNotNot(x: string | null): boolean { return isNull(x) ? !!x : false }
export function testUndef(x: string | undefined): number { return isUndef(x) ? (x ? 1 : 2) : 0 }
export function testText(x: Text | null): boolean { return isNullText(x) ? !x : false }
export function testTextOf(x: Text | null | undefined): boolean { return isNullTextOf(x) ? !x : false }
export function testTextUndef(x: Text | null | undefined): boolean { return isUndefTextOf(x) ? !x : false }
export function testWhile(x: string | null): number { let n = 0; if (isNull(x)) { while (x) { n = n + 1; if (n > 2) break } } return n }
export function testFor(x: string | null): number { let n = 0; if (isNull(x)) { for (let i = 0; x && i < 2; i++) { n = n + 1 } } return n }
export function testClosure(x: string | null): readonly number[] { return isNull(x) ? [1].map((n) => (x ? n : 0)) : [] }

// An operand of a tested `&&` / `||`.
export function testOr(x: string | null, y: boolean): number { if (isNull(x)) { if (x || y) return 1; return 2 } return 0 }
export function testOrRight(x: string | null, y: boolean): number { if (isNull(x)) { if (y || x) return 1; return 2 } return 0 }
export function testAnd(x: string | null, y: boolean): number { if (isNull(x)) { if (x && y) return 1; return 2 } return 0 }
export function testAndRight(x: string | null, y: boolean): number { if (isNull(x)) { if (y && x) return 1; return 2 } return 0 }
export function testAndNum(x: string | null, n: number): number { if (isNull(x)) { if (x && n) return 1; return 2 } return 0 }
export function testOrText(y: Text | null, x: Text | null): number { if (isNullText(x)) { if (y || x) return 1; return 2 } return 0 }
export function testOrFallible(x: string | null, n: number): number { if (isNull(x)) { if (x || positive(n)) return 1; return 2 } return 0 }
export function testAndFallible(x: string | null, n: number): number { if (isNull(x)) { if (positive(n) && x) return 1; return 2 } return 0 }

// Against a nil constant.
export function isNil(x: string | null): boolean { return isNull(x) ? x === null : false }
export function isNilFlipped(x: string | null): boolean { return isNull(x) ? null === x : false }
export function isNotNil(x: string | null): boolean { return isNull(x) ? x !== null : false }
export function isOtherNil(x: string | null | undefined): boolean { return isNullOf(x) ? x === undefined : false }
export function isOtherNotNil(x: string | null | undefined): boolean { return isNullOf(x) ? x !== undefined : false }
export function isUndefined(x: string | undefined): boolean { return isUndef(x) ? x === undefined : false }
export function isUndefinedOf(x: string | null | undefined): boolean { return isUndefOf(x) ? x === undefined : false }
export function isNilText(x: Text | null): boolean { return isNullText(x) ? x === null : false }
export function isNilTextOf(x: Text | null | undefined): boolean { return isNullTextOf(x) ? x === null : false }
export function isNotNilTextOf(x: Text | null | undefined): boolean { return isNullTextOf(x) ? x !== undefined : false }

// Against another value.
export function same(x: string | null, y: string | null): boolean { return isNull(x) ? x === y : false }
export function sameFlipped(x: string | null, y: string | null): boolean { return isNull(x) ? y === x : false }
export function differs(x: string | null, y: string | null): boolean { return isNull(x) ? x !== y : false }
export function sameNil(x: string | null, y: string | null): boolean { return isNull(x) && isNull(y) ? x === y : false }
export function sameText(x: Text | null, y: Text | null): boolean { return isNullText(x) ? x === y : false }
export function sameOf(x: string | null, y: string | null | undefined): boolean { return isNull(x) ? x === y : false }
export function sameNum(x: number | null, y: number | null): boolean { return isNullNum(x) ? x === y : false }

// Its `typeof`.
export function kind(x: string | null): string { return isNull(x) ? typeof x : "none" }
export function isText(x: string | null): boolean { return isNull(x) ? typeof x === "string" : false }

// An operand of a `&&`, a `||`, a `??` or a `? :`, whose value is returned or tested. `orValue` and `andValue` are refused.
export function orValue(x: string | null, y: string | null): string | null { return isNull(x) ? x || y : "none" }
export function andValue(x: string | null, y: string | null): string | null { return isNull(x) ? x && y : "none" }
export function andValueRight(x: string | null, y: boolean): string | null | boolean { return isNull(x) ? y && x : "none" }
export function orValueRight(x: string | null, y: string | null): string | null { return isNull(x) ? y || x : "none" }
export function nullishValue(x: string | null, y: string | null): string | null { return isNull(x) ? x ?? y : "none" }
export function orTested(x: string | null, y: string | null): number { return isNull(x) ? ((x || y) ? 1 : 2) : 0 }
export function andTested(x: string | null, y: string | null): number { return isNull(x) ? ((x && y) ? 1 : 2) : 0 }
export function nullishTested(x: string | null, y: string | null): number { return isNull(x) ? ((x ?? y) ? 1 : 2) : 0 }
export function condTested(x: string | null, c: boolean): number { return isNull(x) ? ((c ? x : null) ? 1 : 2) : 0 }
export function condCompared(x: string | null, c: boolean): boolean { return isNull(x) ? (c ? x : null) === null : false }

// The other places: a local assigned to, a field, a tuple member, an array element, a unit of a string.
export function localTest(c: boolean): number { let y: string | null = null; if (c) y = "q"; if (isNull(y)) { return y ? 1 : 2 } return 0 }
export function assignedTest(): number { let y: string | null = null; return y ? 1 : 2 }
export function assignedIs(): boolean { let y: number | null = null; return y === null }
export function fieldTest(b: Box): number { return isNull(b.v) ? (b.v ? 1 : 2) : 0 }
export function fieldNot(b: Box): boolean { return isNullTextOf(b.w) ? !b.w : false }
export function fieldIs(b: Box): boolean { return isNull(b.v) ? b.v === null : false }
export function fieldIsOf(b: Box): boolean { return isNullTextOf(b.w) ? b.w !== null : false }
export function fieldOptional(b: Box): boolean { return isUndef(b.o) ? b.o === undefined : false }
export function fieldChained(b: Box | undefined): number { return isUndef(b?.o) ? (b?.o ? 1 : 2) : 0 }
export function memberTest(t: readonly [string | null, number]): number { return isNull(t[0]) ? (t[0] ? 1 : 2) : 0 }
export function memberIs(t: readonly [string | null, number]): boolean { return isNull(t[0]) ? t[0] === null : false }
export function elementTest(xs: readonly string[]): number { return isUndef(xs[0]) ? (xs[0] ? 1 : 2) : 0 }
export function elementIs(xs: readonly string[]): boolean { return isUndef(xs[0]) ? xs[0] !== undefined : false }
export function unitTest(s: string): number { return isUndef(s[0]) ? (s[0] ? 1 : 2) : 0 }
export function plainTest(x: null): number { return x ? 1 : 2 }
export function plainIs(x: null): boolean { return x === null }

// A `switch`, and a cast to the nil (refused).
export function switched(x: string | null): number { if (isNull(x)) { switch (x) { case null: return 1; default: return 2 } } return 0 }
export function castTest(x: string | null): number { return (x as null) ? 1 : 2 }

// A claim to a literal: the value is tested, not the literal claimed.
const isEmpty = (x: string): x is "" => x !== "k"
const isZero = (x: number): x is 0 => x !== 5
export function emptyTest(x: string): number { return isEmpty(x) ? (x ? 1 : 2) : 0 }
export function zeroTest(x: number): number { return isZero(x) ? (x ? 1 : 2) : 0 }
export function emptyOr(x: string, y: string): string { return isEmpty(x) ? x || y : "none" }
export function emptyLocal(x: string): number { if (isEmpty(x)) { const y: "" = x; return y ? 1 : 2 } return 0 }
export function emptyFound(xs: readonly string[]): number { const y = xs.filter((x): x is "" => x !== "k")[0]; return y ? 1 : 2 }
export function emptyCast(x: string): number { return (x as "") ? 1 : 2 }
const isYes = (x: string): x is "yes" => x !== "k"
export function truthyTest(x: string): number { return isYes(x) ? (x ? 1 : 2) : 0 }
const isOne = (x: Text): x is 1 => x !== "k"
export function oneTest(x: Text): number { return isOne(x) ? (x ? 1 : 2) : 0 }
const isEmptyOrNull = (x: string | null): x is "" | null => x !== "k"
export function emptyOption(x: string | null): number { return isEmptyOrNull(x) ? (x ? 1 : 2) : 0 }
export function emptyOptionOr(x: string | null, y: string): string { return isEmptyOrNull(x) ? x || y : "none" }
// A value of type `unknown`: its nil is extracted from the carrier, which checks the claim.
const isNullU = (x: unknown): x is null => typeof x !== "number"
export function unknownTest(x: unknown): number { return isNullU(x) ? (x ? 1 : 2) : 0 }
export function unknownIs(x: unknown): boolean { return isNullU(x) ? x === null : false }
export function unknownElement(xs: readonly unknown[]): boolean { return isNullU(xs[0]) ? xs[0] === null : false }
