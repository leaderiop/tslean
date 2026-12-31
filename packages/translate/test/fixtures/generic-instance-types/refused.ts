/** T-P6-767: a value of the type argument is one of the object type that the branch asks for, so the branch runs. The model has the value as it is
 * stored, a text or a list and no record, so the instance is refused. Each function gives `n` and what stands beside it. */

interface Sized { readonly length: number }
function orNumber<T extends Sized | number>(t: T): number {
  return typeof t === "number" ? t : t.length
}
export const text = (n: number): number => orNumber("abc") + n
export const list = (n: number): number => orNumber([n, 2]) + n
export const textOrNumber = (n: number): number => orNumber(n > -1 ? "abc" : 7) + n
export const textOrList = (n: number): number => orNumber(n > -1 ? "abc" : [n, 2]) + n
function orAbsent<T extends Sized | undefined>(t: T): number {
  return t === undefined ? 0 : t.length
}
export const textNoNil = (n: number): number => orAbsent("abc") + n
export const textOrNil = (n: number): number => orAbsent(n > -1 ? "abc" : undefined) + n
export const listNoNil = (n: number): number => orAbsent([n, 2]) + n
const pair = (n: number): readonly [number, string] => [n, "a"]
export const tuple = (n: number): number => orAbsent(pair(n)) + n
export const lambda = (n: number): number => orAbsent((a: number, b: number): number => a + b) + n
function nameOf<T extends { readonly name: string } | undefined>(t: T): number {
  return t === undefined ? 0 : t.name.length
}
const plus = (a: number): number => a + 1
export const nameOfAFunction = (n: number): number => nameOf(plus) + n
function orText<T extends Sized | string>(t: T): number {
  return typeof t === "string" ? 0 : t.length
}
export const listOrText = (n: number): number => orText([n, 2]) + n
function inAField<T extends { readonly a: Sized | number }>(t: T): number {
  return typeof t.a !== "number" ? t.a.length : 0
}
export const textInAField = (n: number): number => inAField({ a: "abc" }) + n
export const listInAField = (n: number): number => inAField({ a: [n, 2] }) + n
function inATuple<T extends readonly [Sized | number]>(t: T): number {
  return typeof t[0] === "number" ? 0 : t[0].length
}
const alone = (): readonly [string] => ["abc"]
export const textInATuple = (n: number): number => inATuple(alone()) + n
function given<F extends () => Sized | number>(f: F): number {
  const r = f()
  return typeof r === "number" ? 0 : r.length
}
export const textGiven = (n: number): number => given(() => "abc") + n
export const listGiven = (n: number): number => given(() => [1, 2]) + n
function toALocal<T extends Sized | null>(t: T): number {
  if (t === null) return 0
  const u: Sized = t
  return u.length
}
export const textToALocal = (n: number): number => toALocal("abc") + n
function inALambda<T extends Sized | number>(t: T): number {
  const f = (): number => (typeof t === "number" ? 0 : t.length)
  return f()
}
export const textInALambda = (n: number): number => inALambda("abc") + n
class Box { readonly length: number = 1 }
function ofAClass<T extends Box | undefined>(t: T): number {
  return t === undefined ? 0 : t.length
}
export const textAsAClass = (n: number): number => ofAClass("abc") + n
function shown<T extends { toString(): string } | undefined>(t: T): number {
  return t === undefined ? 0 : t.toString().length
}
export const boxedMember = (n: number): number => shown("abc") + n
function fixed<T extends { toFixed(digits: number): string } | string>(t: T): number {
  return typeof t === "string" ? 0 : t.toFixed(1).length
}
export const memberOfANumber = (n: number): number => fixed(7) + n
function sizeOf<T extends { readonly size: number } | number>(t: T): number {
  return typeof t === "number" ? 0 : t.size
}
export const setSize = (n: number): number => sizeOf(new Set([n, n + 1])) + n
export const mapSize = (n: number): number => sizeOf(new Map([[n, 1]])) + n
function sourceOf<T extends { readonly source: string } | number>(t: T): number {
  return typeof t === "number" ? 0 : t.source.length
}
export const fieldOfALibraryValue = (n: number): number => sourceOf(/ab/) + n
const sourceLength = (u: { readonly source: string } | number): number => (typeof u === "number" ? 0 : u.source.length)
function handedOn<T extends { readonly source: string } | number>(t: T): number {
  return sourceLength(t)
}
export const libraryValueHandedOn = (n: number): number => handedOn(/ab/) + n
/** Members that take the elements of a list at the type of their result, and a list of `null` whose elements may be out of range. */
type Items = readonly (string | number)[]
const lengthWith = <T extends Items>(t: T): number => t.concat(["x"]).length
export const listConcat = (n: number): number => lengthWith([1, 2]) + n
const lastOf = <T extends Items>(t: T): number => { const u = t.reduce((_, x) => x); return typeof u === "string" ? u.length : u }
export const listReduce = (n: number): number => lastOf([1, 2]) + n
const firstOf = <T extends Items>(t: T): number => { const u = t.reduceRight((_, x) => x); return typeof u === "string" ? u.length : u }
export const listReduceRight = (n: number): number => firstOf([1, 2]) + n
const nullOr = <T extends readonly (number | null)[]>(t: T): number => { const u = t[0]; return u === null ? 1 : u === undefined ? 2 : u }
export const listOfNull = (n: number): number => nullOr([null]) + n
/** At the type of its elements a fold has an emission. */
const folded = <T extends readonly string[]>(t: T): number => t.reduce((a, x) => a + x).length
export const accepted = (n: number): number => folded(["abc", "d"]) + n
const joinedToItself = <T extends (string | number)[]>(t: T): number => t.concat(t).length
export const listConcatItself = (n: number): number => joinedToItself([n]) + 1
