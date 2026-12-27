/** T-P6-262: functions of the module (a constant whose initialiser is the arrow itself) that a type predicate claims give, or take, something
 * else than they are declared with, and constants whose type says another function than their initialiser is. Each exported function takes a
 * number, is run in Node, and is compared with its emitted Lean. One whose name starts with `lied` makes a claim that is false for 1: a
 * model failure there, Node's value for every other number. */
import { farNumber, farOne, farPlain } from "./other.ts"
import type { Two } from "./other.ts"
interface A { readonly _tag: "A"; readonly v: number }
interface Q { readonly _tag: "Q"; readonly v: number }
interface Z { readonly _tag: "Z"; readonly w: number }
type W = A | Q
type W3 = A | Q | Z
type Unnamed = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "Z"; readonly w: number }
const unnamed = (u: Unnamed): number => (u._tag === "Z" ? 50 + u.w : u.v)
interface Box { readonly v: number | undefined }
interface Full { readonly v: number }
type Num = (n: number) => number
type Maybe = (n: number) => number | undefined
type List = (xs: readonly number[]) => number

// ---- The claimed result of a function of the module. ----
const numOf = (n: number): number | undefined => (n === 1 ? undefined : n)
const isNum = (f: Maybe): f is Num => true
const notNum = (f: Maybe): f is Num => false
export function liedNumber(n: number): number { return isNum(numOf) ? numOf(n) + 1 : 0 }
export function liedNegated(n: number): number { if (!isNum(numOf)) return 0; return numOf(n) + 1 }
export function liedNamed(n: number): number { if (isNum(numOf)) { const x = numOf(n); return x + 1 } return 0 }
export function liedReturned(n: number): number { return isNum(numOf) ? numOf(n) : 0 }
export function liedArgument(n: number): number { return isNum(numOf) ? plus(numOf(n)) : 0 }
export function liedNested(n: number): number { return isNum(numOf) ? numOf(numOf(n)) : 0 }
export function liedCallback(n: number): number { return isNum(numOf) ? [n, 2].map((m) => numOf(m) + 1).length : 0 }
export function liedClosure(n: number): number { if (isNum(numOf)) { const g = (): number => numOf(n) + 1; return g() } return 0 }
export function liedListed(n: number): number { if (isNum(numOf)) { const xs = [numOf(n), 2]; return xs.length } return 0 }
export function liedField(n: number): number { if (isNum(numOf)) { const o: Full = { v: numOf(n) }; return o.v } return 0 }
export function liedFar(n: number): number { return isNum(farNumber) ? farNumber(n) + 1 : 0 }
export function notClaimed(n: number): number { return notNum(numOf) ? numOf(n) + 1 : (numOf(n) ?? 9) }
export function askedFirst(n: number): number { return n > 1 && isNum(numOf) ? numOf(n) + 1 : 7 }
export const constantClaimed: number = isNum(numOf) ? numOf(2) + 1 : 0
const plus = (n: number): number => n + 1
const kindOf = (n: number): number | string => (n === 1 ? "x" : n)
const isKind = (f: (n: number) => number | string): f is Num => true
export function liedKind(n: number): number { return isKind(kindOf) ? kindOf(n) + 1 : 0 }
const wOf = (n: number): W => (n === 1 ? { _tag: "Q", v: n } : { _tag: "A", v: n })
const isA = (f: (n: number) => W): f is (n: number) => A => true
export function liedVariant(n: number): number { return isA(wOf) ? wOf(n).v : 0 }
export function liedTag(n: number): number { return isA(wOf) ? wOf(n)._tag.length : 0 }
const wideOf = (n: number): W3 => (n === 1 ? { _tag: "Z", w: n } : n === 2 ? { _tag: "Q", v: n } : { _tag: "A", v: n })
const textOf = (n: number): { readonly _tag: string; readonly v: number } => ({ _tag: n === 1 ? "Q" : "A", v: n })
const isTextA = (f: (n: number) => { readonly _tag: string; readonly v: number }): f is (n: number) => Extract<Unnamed, { readonly _tag: "A" }> => true
export function liedTextTag(n: number): number { return isTextA(textOf) ? unnamed(textOf(n)) + textOf(n)._tag.length : 0 }
const tagged = (w: W): number => (w._tag === "A" ? w.v : 100)
const isSome = (f: (n: number) => W3): f is (n: number) => W => true
export function liedVariants(n: number): number { return isSome(wideOf) ? tagged(wideOf(n)) : 0 }
const listOf = (n: number): readonly (number | undefined)[] => [2, n === 1 ? undefined : n]
const isList = (f: (n: number) => readonly (number | undefined)[]): f is (n: number) => readonly number[] => true
export function liedList(n: number): number { if (isList(listOf)) { let s = 0; for (const x of listOf(n)) s += x; return s } return 0 }
const boxOf = (n: number): Box => ({ v: n === 1 ? undefined : n })
const isFull = (f: (n: number) => Box): f is (n: number) => Full => true
export function liedRecord(n: number): number { return isFull(boxOf) ? boxOf(n).v + 1 : 0 }
const nilOf = (n: number): number | null => (n === 1 ? 5 : null)
const isNil = (f: (n: number) => number | null): f is (n: number) => null => true
export function liedNil(n: number): number { return isNil(nilOf) ? (nilOf(n) === null ? 1 : 2) : 0 }
const bothOf = (n: number): number | null | undefined => (n === 1 ? undefined : n === 2 ? null : n)
const isNull = (f: (n: number) => number | null | undefined): f is (n: number) => number | null => true
export function liedOneNil(n: number): number { return isNull(bothOf) ? (bothOf(n) ?? 9) : 0 }
const none = (): number | undefined => 3
const isNone = (f: () => number | undefined): f is () => number => true
export function noParameter(n: number): number { return isNone(none) ? none() + n : 0 }
const thrower = (n: number): number | undefined => { if (n === 3) throw new Error("three"); return n === 1 ? undefined : n }
export function liedThrower(n: number): number { try { return isNum(thrower) ? thrower(n) + 1 : 0 } catch { return 33 } }
const down = (n: number): number | undefined => (n === 1 ? undefined : n <= 0 ? 0 : (down(n - 2) ?? 4) + 1)
export function liedRecursive(n: number): number { return isNum(down) ? down(n) + 1 : 0 }
const falls: Two = (a) => (a <= 0 ? 0 : falls(a - 1, 7) + 1)
export function recursiveOne(n: number): number { return falls(n, 1) + takesTwo(falls) }
// A generic function gives what its type arguments say, and nothing is claimed of it.
const same = <T>(x: T): T => x
const maybe = <T>(x: T): T | undefined => x
const boxed = <T>(x: T): { readonly v: T } => ({ v: x })
export function generic(n: number): number { return same(n) + (same<number | undefined>(n) ?? 1) + (maybe(n) ?? 2) + boxed(n).v + (boxed<number | undefined>(n).v ?? 3) }

// ---- The claimed parameters. ----
const isWider = (f: Maybe): f is Maybe & Two => true
export function liedParameter(n: number): number { return isWider(numOf) ? numOf(n, 7) + 1 : 0 }
const isFewer = (f: (n: number, m?: number) => number): f is Num => true
const optional = (n: number, m?: number): number => n + (m ?? 10)
export function claimedFewer(n: number): number { return isFewer(optional) ? optional(n) : 0 }

// ---- A constant whose initialiser takes fewer parameters than its type says. ----
const three: List = () => 3
const one: Two = (a) => a + 1
const large: (n: number, i: number) => boolean = (n) => n > 1
const literal: List = function () { return 4 }
const given: Num = (n, m = 5) => n + m
const often: (n: number, m?: number) => number = (n) => n
const loud: Two = (a) => { if (a === 3) throw new Error("three"); return a }
const takesList = (f: List): number => f([1, 2])
const takesTwo = (f: Two): number => f(5, 6)
const same2 = <T>(f: T): T => f
const failing = (n: number): number => { if (n === 2) throw new Error("two"); return n }
interface Holds { readonly f: Two }
const takesHolds = (h: Holds): number => { const f = h.f; return f(7, 8) }
export function passed(n: number): number { return takesList(three) + takesTwo(one) + takesList(literal) + n }
export function called(n: number): number { return three([n]) + one(n, 2) + literal([n, n]) + given(n) + often(n) + often(n, 3) }
export function argumentRuns(n: number): number { try { return one(n, failing(n)) } catch { return 77 } }
export function throws(n: number): number { try { return loud(n, 1) } catch { return 78 } }
export function passedThrows(n: number): number { try { return takesTwo(loud) + n } catch { return 79 } }
export function named(n: number): number { const g = one; const h: List = three; return g(n, 2) + h([n]) + takesTwo(g) }
export function chosen(n: number): number { const g: List = n > 1 ? three : literal; return g([n]) }
export function listed(n: number): number { const fs: readonly Two[] = [one, (a, b) => a + b, farOne]; let s = 0; for (const f of fs) s += f(n, 10); return s }
export function mapped(n: number): number { let s = 0; for (const x of [n, 4].map(one)) s += x; return s }
export function filtered(n: number): number { return [n, 4].filter(large).length }
export function held(n: number): number { const h: Holds = { f: one }; const g = h.f; return g(n, 1) + takesHolds({ f: one }) }
export function optionalPlace(n: number): number { const g: Two | undefined = n > 1 ? one : undefined; return g === undefined ? 0 : g(n, 2) }
export function curried(n: number): number { const g = (): Two => one; const h = g(); return h(n, 3) }
export function far(n: number): number { return farOne(n, 2) + takesTwo(farOne) + (farPlain(n) ?? 1) }
export function handed(n: number): number { const g = same2<Two>(one); return g(n, 1) }
export const constantPassed: number = takesTwo(one) + takesList(three)
export const constantCalled: number = one(1, 2) + three([1])
export const constantNamed: Two = one

// ---- A constant whose initialiser gives less, or takes more, than its type says. ----
const plain: Maybe = (n): number => n
const ofAny: Num = (n: number | undefined) => n ?? 4
const variant: (n: number) => W = (n): A => ({ _tag: "A", v: n })
const nullable: (n: number) => number | null | undefined = (n): number | undefined => (n === 1 ? undefined : n)
const lists: (n: number) => readonly (number | undefined)[] = (n): readonly number[] => [n]
const dropped: (n: number) => void = (n) => n + 1
const takesMaybe = (f: Maybe): number => f(1) ?? 5
const takesNum = (f: Num): number => f(1)
const takesVariant = (f: (n: number) => W): string => f(1)._tag
export function gives(n: number): number { return (plain(n) ?? 7) + takesMaybe(plain) + (plain(n) === undefined ? 1 : 2) }
export function takes(n: number): number { return ofAny(n) + takesNum(ofAny) }
export function givesVariant(n: number): number { const x = variant(n); return (x._tag === "A" ? x.v : 0) + takesVariant(variant).length + tagged(variant(n)) + variant(n)._tag.length }
export function givesNil(n: number): number { const x = nullable(n); return x === undefined ? 20 : x === null ? 30 : x }
export function givesList(n: number): number { let s = 0; for (const x of lists(n)) s += x ?? 50; return s }
export function drops(n: number): number { dropped(n); return n }
export const constantGives: number = (plain(3) ?? 7) + takesMaybe(plain) + takesNum(ofAny)
const digit: (n: number) => 1 | 2 = (n) => (n > 1 ? 1 : 2)
const letter: (n: number) => string = (n): "a" | "bc" => (n > 1 ? "a" : "bc")
const nothing: (n: number) => void = () => {}
const absent: (n: number) => void = (n) => undefined
const few: (n: number) => W3 = (n): A => ({ _tag: "A", v: n })
const size = (w: W3): number => (w._tag === "Z" ? w.w : w._tag === "A" ? w.v : 100)
export function givesOneOfThree(n: number): number { return size(few(n)) }
const first: (n: number) => Unnamed = (n) => ({ _tag: "A", v: n })
const second: (n: number) => Unnamed = (n) => ({ _tag: "Z", w: n })
export function givesUnnamed(n: number): number { return unnamed(first(n)) + unnamed(second(n)) }
export function literals(n: number): number { return digit(n) + (letter(n) + "x").length }
export function givesNothing(n: number): number { const x = absent(n); return (nothing(n) === undefined ? 1 : 2) + (x === undefined ? 10 : 20) }

// ---- In a `try` that carries locals, and as a callback of the library. ----
const direct: Num | undefined = (n) => n + 1
const takesOptional = (f: Num | undefined): number => (f === undefined ? 0 : f(1))
const level: Two = () => 0
export function carried(n: number): number { let s = 0; try { s = one(n, 2); s = s + loud(n, 1); if (isNum(thrower)) s = s + thrower(n + 1) } catch { s = s + 100 } return s }
export function carriedPassed(n: number): number { let s = n; try { s = s + takesTwo(one); s = s + takesTwo((a, b) => loud(a - 2, b)) } catch { s = s + 100 } return s }
export function library(n: number): number { const xs = [n, 5, 2]; const ys = [...xs].sort(level); return ys.length + xs.reduce(one, 0) + xs.map(plain).length + (xs.map(plain)[1] ?? 0) }
export function optionalConstant(n: number): number { return takesOptional(direct) + n }

// ---- A function literal that gives nothing keeps its own parameters: its place may give it more, or only some of what it takes. ----
type Take = (a: number) => void
type TakeTwo = (a: number, b: string) => void
export function voidOfNone(n: number): number { const g: (a: number) => void = () => {}; g(n); return g(n) === undefined ? n : 0 }
export function voidOfNoneTyped(n: number): number { const g: Take = (): void => {}; g(n); return n + 1 }
export function voidOfOne(n: number): number { let seen = 0; const xs: number[] = []; const g: TakeTwo = (a: number): void => { if (a > 1) return }; g(n, "x"); xs.push(n); seen += xs.length; return g(n, "y") === undefined ? seen + n : 0 }
export function voidChosen(n: number): number { const g: Take = n > 1 ? ((a: number): void => { if (a > 2) return }) : ((): void => {}); g(n); return g(n) === undefined ? n + 2 : 0 }
export function voidChosenNamed(n: number): number { const none = (): void => {}; const g: Take = n > 1 ? none : ((): void => {}); return g(n) === undefined ? n + 3 : 0 }
export function voidCast(n: number): number { const g = (() => {}) as Take; return g(n) === undefined ? n + 4 : 0 }
export function voidWider(n: number): number { const g: Take = (_a: number | string): void => {}; return g(n) === undefined ? n + 5 : 0 }
export function voidOptional(n: number): number { const g: Take = (_a?: number): void => {}; return g(n) === undefined ? n + 6 : 0 }
export function voidNested(n: number): number { const f = (): number => { const g: TakeTwo = () => {}; g(n, "x"); return n + 7 }; return f() }
const nothingOf: Take = () => {}
const nothingOfTwo: TakeTwo = (_a) => {}
export function voidConstant(n: number): number { nothingOf(n); nothingOfTwo(n, "x"); return nothingOf(n) === undefined && nothingOfTwo(n, "y") === undefined ? n + 9 : 0 }
