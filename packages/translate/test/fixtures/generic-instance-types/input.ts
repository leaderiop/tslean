/** T-P6-767: TypeScript checks the body of a generic function once, at the constraint of its type parameter. An instance has the type argument in
 * its place, so a value is read at a wider type than it is stored at, or, in a branch that never runs, at one that it never has. */

const none = (): number => 4
const one = (a: number): number => a + 1
const maybe = (a: number): number | undefined => (a > 1 ? a : undefined)

/** A function that takes fewer parameters, or gives less, than the constraint says. */
function applied<F extends (a: number) => number>(f: F, n: number): number {
  return f(n)
}
export const fewerParameters = (n: number): number => applied(none, n) * 100 + applied(one, n)
function appliedTwo<F extends (a: number, b: number) => number>(f: F, n: number): number {
  return f(n, 2)
}
export const noneOfTwo = (n: number): number => appliedTwo(none, n) + appliedTwo(one, n) + appliedTwo((a: number, b: number): number => a - b, n)
function perhaps<F extends (a: number) => number>(f: F | undefined, n: number): number {
  return f?.(n) ?? 0
}
export const optionalFunction = (n: number): number => perhaps(n > 1 ? none : undefined, n)
/** The argument that is dropped is evaluated. */
const checked = (n: number): number => {
  if (n > 1) throw new Error("large")
  return n
}
function evaluated<F extends (a: number) => number>(f: F, n: number): number {
  try {
    return f(checked(n))
  } catch {
    return -1
  }
}
export const droppedArgument = (n: number): number => evaluated(none, n)
function given<F extends (a: number) => number | undefined>(f: F, n: number): number {
  const r = f(n)
  if (r === undefined) return -1
  return r * 2
}
export const resultThatIsThere = (n: number): number => given(one, n) * 100 + given(maybe, n) + given(none, n)
function named<F extends () => number | string>(f: F): number {
  const r = f()
  return typeof r === "number" ? r : r.length * 10
}
export const resultOfOneKind = (n: number): number => named(none) + named(() => "abc") + n
function ran<F extends (a: number) => void>(f: F, n: number): number {
  f(n)
  return n
}
function keptVoid<F extends (a: number) => void>(f: F, n: number): number {
  const r = f(n)
  return n + 1
}
/** `undefined` is a value of `void`. */
export const undefinedAsVoid = (n: number): number => keptVoid((a: number): undefined => undefined, n)
export const resultThatIsDropped = (n: number): number => ran(one, n) + ran(none, n)

/** One kind of a union, and a part of the kinds. */
function lengthOr<T extends string | number>(t: T): number {
  return typeof t === "string" ? t.length : 200
}
export const oneKind = (n: number): number => lengthOr("abc") + lengthOr(n) + lengthOr(n > 1 ? "x" : 1)
function sorted<T extends string | number | boolean>(t: T): number {
  if (typeof t === "string") return t.length
  if (typeof t === "boolean") return t ? 100 : 200
  return t
}
export const someKinds = (n: number): number => sorted(n) + sorted("ab") * 1000 + sorted(n > 1) + sorted(n > 0 ? "a" : 7) + sorted(n > 0 ? true : 7)
function locals<T extends string | number>(t: T): number {
  if (typeof t === "string") {
    const s: string = t
    return s.length
  }
  const m: number = t
  return m + 100
}
export const givenToALocal = (n: number): number => locals(n) + locals("abc")
function listOr<T extends string | readonly string[]>(t: T): number {
  return typeof t === "string" ? t.length : t.length + 100
}
export const listOrText = (n: number): number => listOr("abc") + listOr(["a", "b"]) + listOr(n > 1 ? "a" : ["a", "b"])
function dateOr<T extends Date | number>(t: T): number {
  return typeof t === "number" ? t : t.getTime()
}
export const dateOrNumber = (n: number): number => dateOr(n)
function inALambda<T extends string | number>(t: T): number {
  const f = (): number => (typeof t === "string" ? t.length : 200)
  return f()
}
export const kindInALambda = (n: number): number => inALambda("abc") + inALambda(n)
function elements<T extends string | number>(xs: readonly T[]): number {
  let n = 0
  for (const x of xs) n += typeof x === "string" ? x.length : 100
  return n + xs.map((x) => (typeof x === "string" ? x.length : 1000)).reduce((a, b) => a + b, 0)
}
export const kindOfElements = (n: number): number => elements([n, 2]) + elements(["ab"])
function thrown<T extends string | number>(t: T): number {
  if (typeof t === "string") throw new Error(t)
  return t
}
export const kindInAThrow = (n: number): number => thrown(n)

/** A nil that is there or not. */
function orFive<T extends number | undefined>(t: T): number {
  return t ?? 5
}
export const defaultOf = (n: number): number => orFive(n) * 100 + orFive(undefined) + orFive(n > 1 ? n : undefined)
function whichNil<T extends number | null | undefined>(t: T): number {
  return t === null ? 100 : t === undefined ? 200 : t
}
export const nils = (n: number): number => whichNil(n) + whichNil(null) + whichNil(undefined) + whichNil(n > 1 ? n : null) + whichNil(n > 1 ? n : undefined)
function truth<T extends string | number | undefined>(t: T): number {
  return t ? 1 : 2
}
export const truthOf = (n: number): number => truth(n) + truth("a") * 10 + truth(undefined) * 100
function returned<T extends number | undefined>(t: T): number | undefined {
  if (t === undefined) return t
  return t
}
export const nilReturned = (n: number): number => (returned(n) ?? 100) + (returned(undefined) ?? 200)
function assigned<T extends number | undefined>(t: T): number {
  let s = 0
  for (let i = 0; i < 3; i++) {
    if (t !== undefined) s += t
    if (t === undefined) s += 10
  }
  return s
}
export const nilInALoop = (n: number): number => assigned(n) * 100 + assigned(maybe(n))

/** A field, a member of a tuple and a record in a record. */
function field<T extends { readonly a?: number }>(t: T): number {
  return t.a ?? 3
}
const partly = (n: number): { readonly a?: number } => (n > 1 ? {} : { a: 1 })
export const fieldThatIsThere = (n: number): number => field({ a: n }) * 100 + field(partly(n))
function fieldKind<T extends { readonly a: number | string }>(t: T): number {
  return typeof t.a === "number" ? t.a : t.a.length * 100
}
export const fieldOfOneKind = (n: number): number => fieldKind({ a: n }) + fieldKind({ a: "ab" })
function fieldNil<T extends { readonly a: number | undefined }>(t: T): number {
  if (t.a === undefined) return 0
  return t.a
}
export const fieldThatIsNoNil = (n: number): number => fieldNil({ a: n }) + fieldNil({ a: n > 1 ? 100 : undefined })
function inner<T extends { readonly o: { readonly a: number | string } }>(t: T): number {
  const { o } = t
  return typeof o.a === "string" ? o.a.length * 100 : o.a
}
export const recordInARecord = (n: number): number => inner({ o: { a: n } }) + inner({ o: { a: "abc" } })
function member<T extends readonly [number, string | undefined]>(t: T): number {
  return t[0] + (t[1] === undefined ? 100 : t[1].length)
}
export const memberOfATuple = (n: number): number => member([n, "abc"]) + member([n, undefined])

/** An object type that no value of the type argument has: a text has no `x` and no `kind`, and is no list. The branch never runs. */
function fieldOrText<T extends { readonly x: number } | string>(t: T): number {
  return typeof t === "string" ? 1 : t.x
}
export const noSuchField = (n: number): number => fieldOrText("abc") + n
function taggedOrText<T extends { readonly kind: "a"; readonly length: number } | string>(t: T): number {
  return typeof t === "string" ? t.length : t.length + 100
}
export const oneFieldOfTwo = (n: number): number => taggedOrText("abc") + n
function fieldOrNumber<T extends { readonly x: number } | number>(t: T): number {
  return typeof t === "number" ? t : t.x
}
export const noFieldOfANumber = (n: number): number => fieldOrNumber(n)
/** A member that values of several kinds have, read with no test before it. */
function size<T extends { readonly length: number }>(t: T): number {
  return t.length
}
export const sizeOfEach = (n: number): number => size("abc") * 100 + size([n, n]) + n
function joined<T extends Iterable<string>>(t: T): number {
  let k = 0
  for (const c of t) k += c.length
  return k
}
export const eachText = (n: number): number => joined("abc") * 100 + joined(["a", "bc", "d"]) + n
function first<T extends { readonly [i: number]: string } | number>(t: T): string {
  return typeof t === "number" ? "n" : (t[0] ?? "x")
}
export const placeOfAList = (n: number): number => first(["ab", "c"]).length + n
export const placeOfAText = (n: number): number => first("abc").length + n
function alike<T extends ArrayLike<string> | undefined>(t: T): number {
  return t === undefined ? 0 : t.length
}
export const likeAList = (n: number): number => alike("abc") * 100 + alike(["a"]) * 10 + n
function objectOrText<T extends object | string>(t: T): number {
  return typeof t === "string" ? 1 : 2
}
export const anyObject = (n: number): number => objectOrText([n]) + objectOrText("a") * 10 + objectOrText({ n }) * 100

/** A record, or one of the kinds, that goes on to a place of the whole union: it is converted once. */
interface HasX { readonly x: number }
interface HasXY { readonly x: number; readonly y: number }
type XOrText = HasX | string
const readUnion = (u: XOrText): number => typeof u === "string" ? u.length : u.x
const twoOf = <T extends XOrText>(t: T, n: number): number => { const f = (u: XOrText): number => typeof u === "string" ? u.length : u.x; return f(t) + n }
export const toAParameterOfALocal = (n: number): number => twoOf("abc", n) + twoOf({ x: 4 }, n)
const toFn = <T extends XOrText>(t: T): number => readUnion(t)
export const toAParameter = (n: number): number => toFn({ x: n }) + toFn("ab")
const back = <T extends XOrText>(t: T): XOrText => t
export const toAResult = (n: number): number => readUnion(back({ x: n })) + readUnion(back("ab"))
const inRec = <T extends XOrText>(t: T): { readonly u: XOrText } => ({ u: t })
export const toAField = (n: number): number => readUnion(inRec({ x: n }).u) + readUnion(inRec("ab").u)
const listed = <T extends XOrText>(t: T): readonly XOrText[] => [t, t]
export const toAnElement = (n: number): number => listed({ x: n }).reduce((a, u) => a + readUnion(u), 0)
const optLocal = <T extends HasX | undefined>(t: T): number => { const u: HasX | undefined = t; return u === undefined ? 0 : u.x }
export const toAnOptionalLocal = (n: number): number => optLocal({ x: n }) + optLocal(undefined)
const optFn = (u?: HasX): number => u === undefined ? 0 : u.x
const opt2 = <T extends HasX | undefined>(t: T): number => optFn(t)
export const toAnOptionalParameter = (n: number): number => opt2({ x: n }) + opt2(undefined) + opt2(n > 1 ? { x: 1 } : undefined)
const fieldRead = <T extends { readonly u: XOrText }>(t: T): number => readUnion(t.u)
export const fieldToAParameter = (n: number): number => fieldRead({ u: { x: n } }) + fieldRead({ u: "ab" })
const widerRecord = (n: number): HasXY => ({ x: n, y: 2 })
export const widerRecordToAUnion = (n: number): number => toFn(widerRecord(n))
export const widerRecordOrNil = (n: number): number => opt2(widerRecord(n)) + optLocal(widerRecord(n))
const branch = <T extends XOrText>(t: T, b: boolean): number => readUnion(b ? t : "abcd")
export const branchToAParameter = (n: number): number => branch({ x: n }, n > 1)
const memberRead = <T extends readonly [XOrText, number]>(t: T): number => readUnion(t[0]) + t[1]
const pairOfX = (n: number): readonly [HasX, number] => [{ x: n }, 1]
export const memberToAParameter = (n: number): number => memberRead(pairOfX(n))
type Shape = { readonly k: "a"; readonly x: number } | { readonly k: "b"; readonly y: number }
const area = (s: Shape): number => s.k === "a" ? s.x : s.y
const viaShape = <T extends Shape | undefined>(t: T): number => t === undefined ? 0 : area(t)
const shapeOf = (n: number): Shape => n > 1 ? { k: "a", x: n } : { k: "b", y: 9 }
export const taggedUnionOrNil = (n: number): number => viaShape(shapeOf(n))
const nestedU = <T extends { readonly o: { readonly u: XOrText } }>(t: T): number => { const { o } = t; return readUnion(o.u) }
export const nestedToAParameter = (n: number): number => nestedU({ o: { u: { x: n } } })
const letU = <T extends XOrText>(t: T): number => { let u: XOrText = "a"; u = t; return readUnion(u) }
export const toALocalWrittenLater = (n: number): number => letU({ x: n })
const resultRead = <F extends () => XOrText>(f: F): number => readUnion(f())
export const resultToAParameter = (n: number): number => resultRead(() => ({ x: n })) + resultRead(() => "ab")
const resL = <F extends () => XOrText>(f: F): number => { const u = f(); return readUnion(u) }
export const resultHeldInALocal = (n: number): number => resL(() => ({ x: n })) + resL(() => "ab")
/** A text read at a union that has text stays one, whatever else the union has. */
function fieldKindOnly<T extends { readonly a: { readonly length: number } | string }>(t: T): number {
  return typeof t.a === "string" ? 7 : 0
}
export const textInAUnion = (n: number): number => fieldKindOnly({ a: "abc" }) + n
/** A name given to the value first. */
const named2 = <T extends XOrText>(t: T): number => { const u = t; const w: XOrText = u; return readUnion(w) }
export const namedFirst = (n: number): number => named2({ x: n }) + named2("a")
const fieldNamed = <T extends { readonly u: XOrText }>(t: T): number => { const u = t.u; return typeof u === "string" ? 1 : u.x }
export const fieldNamedFirst = (n: number): number => fieldNamed({ u: { x: n } }) + fieldNamed({ u: "a" })
const fieldNil2 = <T extends { readonly u: HasX | undefined }>(t: T): number => { const { u } = t; return u === undefined ? 1 : u.x }
export const fieldTakenOut = (n: number): number => fieldNil2({ u: { x: n } }) + fieldNil2({ u: undefined })
const fieldLet = <T extends { readonly u: XOrText }>(t: T): number => { let u = t.u; if (typeof u === "string") u = { x: 9 }; return typeof u === "string" ? 0 : u.x }
export const nameWrittenLater = (n: number): number => fieldLet({ u: { x: n } })
const listUnion = <T extends XOrText>(ts: readonly T[]): number => ts.map((t) => readUnion(t)).reduce((a, b) => a + b, 0)
export const elementsToAParameter = (n: number): number => listUnion([{ x: n }]) + listUnion(["ab", "c"])
const compared = <T extends number | string>(t: T, n: number): boolean => { const u: number | string = t; return u === n }
export const comparedAsAUnion = (n: number): boolean => compared(n, 2)
const nilHandedOn = <T extends number | null | undefined>(t: T): number => { const f = (v: number | null | undefined): number => v ?? 9; return f(t) }
export const nilToAParameter = (n: number): number => nilHandedOn(n) + nilHandedOn(null) + nilHandedOn(undefined) + nilHandedOn(n > 1 ? n : null)
/** A list whose elements are narrower than the constraint: a read of an element is an option of it. */
type Items = readonly (string | number)[]
const readItem = (u: string | number | undefined): number => u === undefined ? 50 : typeof u === "string" ? u.length : u
const readItems = (u: Items): number => u.reduce<number>((a, x) => a + readItem(x), 0)
const itemTested = <T extends Items>(t: T): number => t.length + (typeof t[0] === "number" ? t[0] : 40)
export const elementTested = (n: number): number => itemTested([n, 2]) + itemTested(["a"])
const itemNamed = <T extends Items>(t: T): number => { const u = t[0]; return u === undefined ? 0 : typeof u === "number" ? u : u.length }
export const elementNamed = (n: number): number => itemNamed([n, 2]) + itemNamed(["abc"])
const itemAt = <T extends Items>(t: T, i: number): number => readItem(t[i])
export const elementToAParameter = (n: number): number => itemAt([5, 6], n) + itemAt(["abc"], n)
const itemThere = <T extends Items>(t: T): number => { const u = t[0]!; return typeof u === "string" ? 1 : u }
export const elementAsserted = (n: number): number => itemThere([n]) + itemThere(["abc"])
const itemsTaken = <T extends Items>(t: T): number => { const [a, b] = t; return readItem(a) + readItem(b) }
export const elementsTakenOut = (n: number): number => itemsTaken([n]) + itemsTaken(["abc", "d"])
const itemInBranch = <T extends Items>(t: T): number => { if (typeof t[0] === "string") { const u = t[0]; return u.length } return 3 }
export const elementNamedInABranch = (n: number): number => itemInBranch([n]) + itemInBranch(["abc"])
const itemOfField = <T extends { readonly xs: Items }>(t: T): number => readItem(t.xs[1])
export const elementOfAField = (n: number): number => itemOfField({ xs: [n, n] }) + itemOfField({ xs: ["a", "bc"] })
const itemOrNil = <T extends readonly (number | undefined)[]>(t: T): number => { const u = t[0]; return (u === undefined ? 4 : u) + (t[0] ?? 8) }
export const elementOrNil = (n: number): number => itemOrNil([n]) + itemOrNil([undefined, n])
const itemOrNull = <T extends readonly (number | null)[]>(t: T): number => { const u = t[0]; return u === null ? 1 : u === undefined ? 2 : u }
export const elementNeverNull = (n: number): number => itemOrNull([n])
const itemMissing = <T extends Items>(t: T): boolean => t[0] === undefined
export const elementComparedWithNil = (n: number): boolean => itemMissing([n]) || itemMissing(["abc"])
const itemOfItem = <T extends readonly Items[]>(t: T): number => { const u = t[0]; return u === undefined ? 0 : readItems(u) + readItem(t[0]?.[0]) }
export const listInAList = (n: number): number => itemOfItem([[n, 2]]) + itemOfItem([["a"]])
const itemOfMaybe = <T extends Items | undefined>(t: T): number => readItem(t?.[0]) + readItem(t?.at(0)) + readItems(t?.slice(1) ?? [])
export const elementOfAListOrNil = (n: number): number => itemOfMaybe([n, 2]) + itemOfMaybe(undefined) + itemOfMaybe(["a"])
const itemsByMember = <T extends Items>(t: T): number => { const u = t.at(-1); return readItem(u) + readItems(t.slice(1)) + readItems(t.toSorted()) + readItems(t.toSorted((a, b) => readItem(a) - readItem(b))) }
export const elementsByAMember = (n: number): number => itemsByMember([n, 1]) + itemsByMember(["abc"])
const wordsJoined = <T extends readonly string[]>(t: T): number => t.concat(["x"]).length + t.length
export const sameElements = (n: number): number => wordsJoined(["abc", "d"]) + n
/** An element after a test of it: there, or only the nil. */
const itemPresent = <T extends Items>(t: T): number => t[0] !== undefined ? readItem(t[0]) : 0
export const elementPresent = (n: number): number => itemPresent([n]) + itemPresent(["abc"])
const itemKept = <T extends Items>(t: T): number => { if (t[0] !== undefined) { const u = t[0]; return readItem(u) } return 0 }
export const elementKept = (n: number): number => itemKept([n]) + itemKept(["abc"])
const itemAbsent = <T extends Items>(t: T): number => t[0] === undefined ? readItem(t[0]) : 1
const few = (n: number): readonly number[] => n > 1 ? [n] : []
export const elementAbsent = (n: number): number => itemAbsent(few(n))
const itemOptional = <T extends readonly (string | number | undefined)[]>(t: T): number => readItem(t[0]) + readItem(t.at(1))
const holes = (n: number): readonly (number | undefined)[] => [n > 1 ? n : undefined, n]
export const elementOptional = (n: number): number => itemOptional(holes(n)) + itemOptional([n, 2])
const itemsFolded = <T extends Items>(t: T): number => t.reduce<number>((a, x) => a + readItem(x), 0)
export const elementsFolded = (n: number): number => itemsFolded([n, 2]) + itemsFolded(["abc"])
