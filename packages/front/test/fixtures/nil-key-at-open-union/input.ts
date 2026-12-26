// T-P6-297: a key that is there and holds `undefined` or `null`, where a record flows into a union of records with no tag.
// `"b" in u` is `true` for it in Node; the open record of the union has the key only with a value.
export type U = { readonly a: number } | { readonly b: string }
export type V = { readonly a: number; readonly c?: string } | { readonly b: string }
export type Rec = { readonly a: number } | { readonly b: { readonly n: number } }
export type Tagged = { readonly k: "x"; readonly u: U } | { readonly k: "y" }
export type Absent = "s" | undefined
export type Common = { readonly n: string | undefined; readonly a: string } | { readonly n: string | undefined; readonly b: string }
export type Wide = { readonly a: string } | { readonly b: string } | { readonly n: string }
type Kinds = { readonly k: "x"; readonly a: number; readonly b?: string } | { readonly k: "y"; readonly a: number; readonly b: string }
type Kinded = { readonly k: "x" | "y"; readonly a: number } | { readonly k: "x" | "y"; readonly b: string }
type Nil = { readonly a: number; readonly b: undefined }
/** The type of the build `{ a: 0, ...(b !== undefined ? { b } : {}) }`: only the build says that its key holds a value. */
type Built = { a: number; b?: string }
/** A tagged union with records with no tag in one of its variants. */
type Pair = { readonly k: "x"; readonly u: { readonly a: number; readonly b?: string | undefined } } | { readonly k: "y"; readonly u: U }
type PairAlike = { readonly k: "x"; readonly u: Full } | { readonly k: "y"; readonly u: Built }
type PairFull = { readonly k: "x"; readonly u: Built } | { readonly k: "y"; readonly u: Full }
type Full = { readonly a: number; readonly b: string }
interface Holder {
  readonly u: U
}
interface Listing {
  readonly us: readonly U[]
}
interface Updated {
  readonly u: U
  readonly n: number
}

export function hasB(u: U): boolean {
  return "b" in u
}

// --- The key may hold no value: refused.
export function local(): boolean {
  const w = { a: 0, b: undefined }
  const u: U = w
  return "b" in u
}
export function literal(): boolean {
  const u: U = { a: 0, b: undefined }
  return "b" in u
}
export function shorthand(b: string | undefined): U {
  return { a: 0, b }
}
export function param(w: Nil): boolean {
  return hasB(w)
}
export function nullKey(w: { readonly a: number; readonly b: null }): U {
  return w
}
export function maybe(w: { readonly a: number; readonly b: string | undefined }): U {
  return w
}
export function maybeBoth(w: { readonly a: number; readonly b: string | null | undefined }): U {
  return w
}
export function aliased(w: { readonly a: number; readonly b: Absent }): U {
  return w
}
export function maybeRecord(w: { readonly a: number; readonly b: { readonly n: number } | undefined }): Rec {
  return w
}
export function optional(w: { readonly a: number; readonly b?: string }): U {
  return w
}
export function optionalOfMember(): V {
  const w: { readonly a: number; readonly c?: string } = { a: 0 }
  return w
}
export function cast(): boolean {
  const w = { a: 0, b: undefined }
  return "b" in (w as U)
}
export function element(xs: readonly Nil[]): readonly U[] {
  return xs
}
export function inList(w: Nil): readonly U[] {
  return [w]
}
export function fieldOfField(): boolean {
  const w = { u: { a: 0, b: undefined } }
  const h: { readonly u: U } = w
  return "b" in h.u
}
export function inVariant(): Tagged {
  const w = { k: "x" as const, u: { a: 0, b: undefined } }
  return w
}
export function mapValue(m: ReadonlyMap<string, Nil>): ReadonlyMap<string, U> {
  return m
}
function make(): Nil {
  return { a: 0, b: undefined }
}
export function ofResult(): boolean {
  return hasB(make())
}
export function functionResult(f: () => Nil): () => U {
  return f
}
export function assigned(w: Nil): boolean {
  let u: U = { a: 1 }
  u = w
  return "b" in u
}
export function besideText(w: Nil): string | U {
  return w
}
export function arm(c: boolean, w: Nil): U {
  return c ? { b: "s" } : w
}
export function copied(): U {
  const w = { a: 0, b: undefined }
  return { ...w }
}
export function merged(c: boolean, b: string | undefined): U {
  return { a: 0, ...(c ? { b } : {}) }
}
export function mergedElse(c: boolean, b: string | undefined): U {
  return { a: 0, ...(c ? {} : { b }) }
}
export function firstArm(n: number, b: string | undefined): U | undefined {
  return n === 0 ? { a: 1, ...(b !== "" ? { b } : {}) } : n === 1 ? undefined : { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function lastArm(n: number, b: string | undefined): U | undefined {
  return n === 0 ? { a: 1, ...(b !== undefined ? { b } : {}) } : n === 1 ? undefined : { a: 1, ...(b !== "" ? { b } : {}) }
}
export function taggedArm(n: number, s: Kinds, b: string | undefined): Kinded | undefined {
  return n === 0 ? s : n === 1 ? undefined : { k: "x", a: 1, ...(b !== undefined ? { b } : {}) }
}
function perhaps(c: boolean, b: string | undefined): { readonly b: string | undefined } | undefined {
  return c ? { b } : undefined
}
export function copiedOrNone(c: boolean, b: string | undefined): U {
  return { ...perhaps(c, b), a: 0 }
}
/** The key of the outer record holds a value, the one of the record below does not. */
export function sameNameBelow(w: Nil, b: string | undefined): { readonly b?: string; readonly u: U } {
  return { u: w, ...(b !== undefined ? { b } : {}) }
}
/** A field that every member of the first union requires, and one member of the second. */
export function requiredElsewhere(c: Common): Wide {
  return c
}
function makeCommon(): Common {
  return { n: undefined, a: "x" }
}
export function copiedRequired(c: boolean): Wide {
  return { a: "x", ...(c ? makeCommon() : {}) }
}
/** The merge is built at the open record itself: the checker gives it no record of its own. */
export function mergedAtUnion(c: boolean): U {
  return { a: 0, ...(c ? { b: undefined } : {}) }
}
export function copiedAtUnion(c: boolean): U {
  const w = { b: undefined }
  return { a: 0, ...(c ? w : {}) }
}
class Held {
  readonly a = 0
  readonly b = undefined
}
export function instance(): U {
  return new Held()
}
const CONSTANT = { a: 0, b: undefined }
export function ofConstant(): U {
  return CONSTANT
}
export function pushed(w: Nil): readonly U[] {
  const xs: U[] = []
  xs.push(w)
  return xs
}
/** Records that hold themselves: the walk meets the two types of the build again below it, where no build shows the key. */
type Chained = { readonly a: number; readonly h: Chain | undefined } | { readonly b: string; readonly h: Chain | undefined }
interface Chain {
  readonly v: Chained
}
interface NilChain {
  readonly v: { a: number; b?: string | undefined; h: NilChain | undefined }
}
export function sameBelow(b: string | undefined, h: NilChain | undefined): Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
export function sameBelowOrNone(n: number, b: string | undefined, h: NilChain | undefined): Chained | undefined {
  return n === 0 ? undefined : { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
export function sameBelowBesideText(b: string | undefined, h: NilChain | undefined): string | Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
type Listed = { readonly a: number; readonly h: List } | { readonly b: string; readonly h: List }
interface List {
  readonly vs: readonly Listed[]
}
interface NilList {
  readonly vs: readonly { a: number; b?: string | undefined; h: NilList }[]
}
export function sameBelowInList(b: string | undefined, h: NilList): Listed {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}

/** Below a build, what is written at each place decides, and every one that may write there. */
export function writtenBelow(b: string | undefined): Holder {
  return { u: { a: 0, b } }
}
export function secondWriter(c: boolean, b: string | undefined, w: Nil): Holder {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: w } : {}) }
}
export function firstWriter(c: boolean, b: string | undefined, w: Nil): Holder {
  return { u: w, ...(c ? { u: { a: 0, ...(b !== undefined ? { b } : {}) } } : {}) }
}
/** The other writer has the type of the build, so the type of the field is the same. */
export function secondWriterAlike(c: boolean, b: string | undefined, w: Built): Holder {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: w } : {}) }
}
export function firstWriterAlike(c: boolean, b: string | undefined, w: Built): Holder {
  return { u: w, ...(c ? { u: { a: 0, ...(b !== undefined ? { b } : {}) } } : {}) }
}
export function elseWriterAlike(c: boolean, b: string | undefined, w: Built): Holder {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? {} : { u: w }) }
}
export function copiedAlike(c: boolean, b: string | undefined, w: Built): Holder {
  const h = { u: w }
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? h : {}) }
}
export function writtenOverOnce(c: boolean, b: string | undefined): U {
  return { a: 0, ...{ b }, ...(c ? { b: "x" } : {}) }
}
export function choiceBelow(c: boolean, b: string | undefined, w: Built): Holder {
  return { u: c ? { a: 0, ...(b !== undefined ? { b } : {}) } : w }
}
export function defaultBelow(b: string | undefined, w: Built | undefined): Holder {
  return { u: w ?? { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function secondElementAlike(b: string | undefined, w: Built): readonly U[] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }, w]
}
export function firstElementAlike(b: string | undefined, w: Built): readonly U[] {
  return [w, { a: 0, ...(b !== undefined ? { b } : {}) }]
}
export function elementsSpreadAlike(b: string | undefined, ws: readonly Built[]): Listing {
  return { us: [{ a: 0, ...(b !== undefined ? { b } : {}) }, ...ws] }
}
export function secondElement(b: string | undefined, w: Nil): readonly U[] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }, w]
}
export function secondMember(b: string | undefined, w: Nil): readonly [U, U] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }, w]
}
export function elementsSpread(b: string | undefined, ws: readonly Nil[]): Listing {
  return { us: [{ a: 0, ...(b !== undefined ? { b } : {}) }, ...ws] }
}
export function memberSpread(b: string | undefined, ws: readonly [Nil]): readonly U[] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }, ...ws]
}
export function armBelow(c: boolean, b: string | undefined, w: Nil): Holder {
  return c ? { u: w } : { u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
/** The copy of a value is what its type says. */
export function copiedBelow(w: { readonly u: Nil }, b: string | undefined): Holder & { readonly z?: string } {
  return { ...w, ...(b !== undefined ? { z: b } : {}) }
}
export function returned(w: Built): (b: string | undefined) => U {
  return (b) => (b === "x" ? w : { a: 0, ...(b !== undefined ? { b } : {}) })
}
export function returnedInBody(): (b: string | undefined) => U {
  return (b) => {
    return { a: 0, b }
  }
}
export function besideTextBelow(c: boolean, b: string | undefined, t: string | Nil): { readonly u: string | U } {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: t } : {}) }
}
interface Cell {
  readonly v: Linked
}
type Linked = { readonly a: number; readonly l: Cell | undefined; readonly r: Cell | undefined } | { readonly b: string; readonly l: Cell | undefined; readonly r: Cell | undefined }
interface NilCell {
  readonly v: { a: number; b?: string | undefined; l: NilCell | undefined; r: NilCell | undefined }
}
export function recursiveBelow(b: string | undefined, w: NilCell): Holding {
  return { l: { v: { a: 1, l: w, r: undefined, ...(b !== undefined ? { b } : {}) } } }
}
interface Holding {
  readonly l: Cell
}
/** The argument of a library call is a flow too. */
export function pushedBuild(b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push({ a: 0, b })
  return xs
}
export function pushedBelow(b: string | undefined, w: Built): readonly Listing[] {
  const xs: Listing[] = []
  xs.push({ us: [{ a: 0, ...(b !== undefined ? { b } : {}) }, w] })
  return xs
}
export function joined(us: readonly U[], b: string | undefined, w: Built): readonly U[] {
  return us.concat([{ a: 0, ...(b !== undefined ? { b } : {}) }, w])
}

/** Two builds of one type in one value: each is known on its own. */
export function twoFields(b: string | undefined): { readonly u: U; readonly v: U } {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, v: { a: 0, ...(b !== "" ? { b } : {}) } }
}
export function secondDefault(b: string | undefined, w: Built): Holder {
  return { u: (b === "" ? undefined : { a: 0, ...(b !== undefined ? { b } : {}) }) ?? w }
}
export function textAlike(c: boolean, b: string | undefined, t: string | Built): { readonly u: string | U } {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: t } : {}) }
}
export function memberAfterSpread(ps: readonly [Full, Full], w: Built): readonly [U, U, U] {
  return [...ps, w]
}
export function firstReturn(w: Built): (b: string | undefined) => U {
  return (b) => {
    if (b === "x") return w
    return { a: 0, ...(b !== undefined ? { b } : {}) }
  }
}
export function lastReturn(w: Built): (b: string | undefined) => U {
  return (b) => {
    if (b === "x") return { a: 0, ...(b !== undefined ? { b } : {}) }
    return w
  }
}
export function castBelow(c: boolean, b: string | undefined, w: Built): Holder {
  return { u: (c ? { a: 0, ...(b !== undefined ? { b } : {}) } : w) as Built }
}
/** What a cast makes of a value that is not built there is the type of the cast. */
export function castName(x: { readonly a: number }): Holder {
  return { u: x as Built }
}
export function variantsAlike(c: boolean, b: string | undefined, w: Built): Pair {
  return c ? { k: "x", u: { a: 0, ...(b !== undefined ? { b } : {}) } } : { k: "y", u: w }
}
export function variantByType(c: boolean, p: PairAlike): Pair {
  return c ? { k: "x", u: { a: 0 } } : p
}
export function storedAlike(m: ReadonlyMap<string, U>, w: Built): ReadonlyMap<string, U> {
  const n = new Map(m)
  n.set("x", w)
  return n
}
export function valuesOf(b: string | undefined, w: Built): readonly U[] {
  return Object.values<U>({ x: { a: 0, ...(b !== undefined ? { b } : {}) }, y: w })
}
/** Parentheses and `satisfies` leave the argument what it is. */
export function pushedNameInParens(w: Built): readonly U[] {
  const xs: U[] = []
  xs.push((w))
  return xs
}
export function pushedSatisfies(b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push(({ a: 0, b }) satisfies U)
  return xs
}
/** A tag that is not written as one is any of them. */
export function tagUnknown(k: "x" | "y", w: Built): { readonly v: Pair } {
  return { v: { k, u: w } as PairAlike }
}
export function narrowedAlike(c: boolean, p: PairAlike): { readonly v: Pair } {
  if (p.k === "x") return { v: p }
  return { v: c ? p : { k: "x", u: { a: 0 } } }
}

// --- The key holds a value whenever it is there: admitted.
export function valued(b: string): U {
  return { a: 0, b }
}
export function every(w: { readonly a: number; readonly b: string }): U {
  return w
}
export function leftOut(a: number, b: string | undefined): U {
  return { a, ...(b !== undefined ? { b } : {}) }
}
export function leftOutInArm(c: boolean, b: string | undefined): U {
  return c ? { b: "s" } : { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function leftOutOrNone(c: boolean, b: string | undefined): U | undefined {
  return c ? undefined : { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function leftOutBesideText(b: string | undefined): string | U {
  return { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function leftOutNested(b: string | undefined): U {
  return { a: 1, ...{ ...(b !== undefined ? { b } : {}) } }
}
export function overridden(w: Nil): U {
  return { ...w, b: "x" }
}
export function present(b: string | undefined): U {
  return b === undefined ? { a: 0 } : { a: 0, b }
}
export function leftOutInArms(n: number, b: string | undefined): U | undefined {
  return n === 0 ? { a: 1, ...(b !== undefined ? { b } : {}) } : n === 1 ? undefined : { a: 2, ...(b === undefined ? {} : { b }) }
}
export function overriddenInside(c: boolean): U {
  const w = { b: undefined }
  return { a: 1, ...(c ? { ...w, b: "x" } : {}) }
}
export function leftOutTagged(n: number, b: string | undefined): Kinded | undefined {
  return n === 0 ? { k: "x", a: 1, ...(b !== undefined ? { b } : {}) } : n === 1 ? undefined : { k: "y", a: 2, b: "s" }
}
export function copiedUnion(u: U): U {
  return { ...u }
}
/** The merge is itself records with no tag, each with an `n`. */
export function builtCommon(c: boolean, n: string | undefined): Common {
  return { n, ...(c ? { a: "x" } : { b: "y" }) }
}
/** Every member requires `n`, so its key is there in every value. */
export function common(w: { readonly n: string | undefined; readonly a: string; readonly b: string }): Common {
  return w
}
/** A union of records with no tag into a wider one: an optional field of the first is under the same rule. */
function wide(): U {
  return { a: 1 }
}
export function wider(): { readonly a: number } | { readonly b: string } | { readonly d: number } {
  return wide()
}
/** A record that is no union keeps its rule: an absent key and one that is `undefined` are one there. */
export function closed(w: Nil): { readonly a: number; readonly b?: string | undefined } {
  return w
}
export function closedMerge(c: boolean): { readonly a: number; readonly b?: string | undefined } {
  return { a: 0, ...(c ? { b: undefined } : {}) }
}
export function widerInList(): readonly ({ readonly a: number } | { readonly b: string } | { readonly d: number })[] {
  const us: readonly U[] = [{ a: 1 }]
  return us
}
interface FullChain {
  readonly v: { a: number; b: string; h: FullChain | undefined }
}
export function fullBelow(b: string | undefined, h: FullChain | undefined): Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
export function ownBelow(b: string | undefined, h: Chain | undefined): Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
/** A build below the value is known by what it writes too. */
export function fieldBelow(b: string | undefined): Holder {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
function take(h: Holder): boolean {
  return "b" in h.u
}
export function argumentBelow(b: string | undefined): boolean {
  return take({ u: { a: 0, ...(b !== undefined ? { b } : {}) } })
}
export function variantBelow(b: string | undefined): Tagged {
  return { k: "x", u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function elementBuilt(b: string | undefined): readonly U[] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }]
}
export function updatedBelow(b: string | undefined, o: Updated): Updated {
  return { ...o, u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function mergedBelow(b: string | undefined, c: boolean): Holder & { readonly z?: number } {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { z: 1 } : {}) }
}
export function builtTwice(b: string | undefined): { readonly v: Holder } {
  return { v: { u: { a: 0, ...(b !== undefined ? { b } : {}) } } }
}
interface FullCell {
  readonly v: { a: number; b: string; l: FullCell | undefined; r: FullCell | undefined }
}
export function recursiveFull(b: string | undefined, w: FullCell): Holding {
  return { l: { v: { a: 1, l: w, r: undefined, ...(b !== undefined ? { b } : {}) } } }
}
export function defaultFull(b: string | undefined): Holder {
  return { u: (b === "" ? undefined : { a: 0, ...(b !== undefined ? { b } : {}) }) ?? { a: 1, ...(b === undefined ? {} : { b }) } }
}
export function memberBuilt(b: string | undefined): readonly [U, number] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }, 1]
}
/** Each member of a tuple is known on its own. */
export function membersApart(b: string | undefined, w: Nil): readonly [U, { readonly a: number; readonly b?: string | undefined }] {
  return [{ a: 0, ...(b !== undefined ? { b } : {}) }, w]
}
export function elementsOfBuilt(b: string | undefined, us: readonly U[]): Listing {
  return { us: [...us, ...[{ a: 0, ...(b !== undefined ? { b } : {}) }]] }
}
export function fieldOfSpread(b: string | undefined): Holder {
  return { ...{ u: { a: 0, ...(b !== undefined ? { b } : {}) } } }
}
export function writtenOver(c: boolean, b: string | undefined): U {
  return { a: 0, ...(c ? { b } : {}), b: "x" }
}
export function writtenOverInBoth(c: boolean, b: string | undefined): U {
  return { a: 0, ...{ b }, ...(c ? { b: "x" } : { b: "y" }) }
}
export function writtenOverBelow(c: boolean, b: string | undefined, w: Nil): Holder {
  return { ...(c ? { u: w } : {}), u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function textBelow(b: string | undefined): { readonly u: string | U } {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function optionalBelow(b: string | undefined): { readonly u?: U } {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function armsBelow(c: boolean, b: string | undefined, w: { readonly a: number; readonly b: string }): Holder {
  return c ? { u: w } : { u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function returnedBuild(): (b: string | undefined) => U {
  return (b) => ({ a: 0, ...(b !== undefined ? { b } : {}) })
}
export function returnedBelow(): { readonly f: (b: string | undefined) => Holder } {
  return {
    f: (b) => {
      return { u: { a: 0, ...(b !== undefined ? { b } : {}) } }
    },
  }
}
export function pushedFull(b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push({ a: 0, ...(b !== undefined ? { b } : {}) })
  return xs
}
export function pushedFullBelow(b: string | undefined): readonly Listing[] {
  const xs: Listing[] = []
  xs.push({ us: [{ a: 0, ...(b !== undefined ? { b } : {}) }] })
  return xs
}
export function joinedFull(us: readonly U[], b: string | undefined): readonly U[] {
  return us.concat([{ a: 0, ...(b !== undefined ? { b } : {}) }])
}
export function joinedBelow(hs: readonly Holder[], b: string | undefined): readonly Holder[] {
  return hs.concat([{ u: { a: 0, ...(b !== undefined ? { b } : {}) } }])
}
export function stored(m: ReadonlyMap<string, U>, b: string | undefined): ReadonlyMap<string, U> {
  const n = new Map(m)
  n.set("x", { a: 0, ...(b !== undefined ? { b } : {}) })
  return n
}
export function forced(c: boolean, b: string | undefined): Holder {
  return { u: (c ? undefined : { a: 0, ...(b !== undefined ? { b } : {}) })! }
}
export function castBuild(b: string | undefined): Holder {
  return { u: { a: 0, ...(b !== undefined ? { b } : {}) } as Built }
}
/** Only the variant with no records with no tag may hold the key without a value. */
export function variantsApart(c: boolean, b: string | undefined, w: Built): Pair {
  return c ? { k: "x", u: w } : { k: "y", u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function variantsByType(c: boolean, b: string | undefined, p: { readonly k: "x"; readonly u: Built } | { readonly k: "y"; readonly u: Full }): Pair {
  return c ? p : { k: "y", u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function writtenOverByArms(c: boolean, b: string | undefined): U {
  return { a: 0, ...(c ? { b } : {}), ...(c ? { b: "x" } : { b: "y" }) }
}
export function updatedOver(o: { readonly u: Built; readonly n: number }, b: string | undefined): Updated {
  return { ...o, u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function tuplesApart(c: boolean, p: readonly [Full, Built], w: Built, b: string | undefined): readonly [U, { readonly a: number; readonly b?: string | undefined }] {
  return c ? p : [{ a: 0, ...(b !== undefined ? { b } : {}) }, w]
}
export function valuesFull(b: string | undefined): readonly U[] {
  return Object.values<U>({ x: { a: 0, ...(b !== undefined ? { b } : {}) } })
}
export function generated(bs: readonly (string | undefined)[]): readonly U[] {
  return bs.map<U>((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))
}
export function writtenOverByArmsBelow(c: boolean, b: string | undefined, w: Built): Holder {
  return { ...(c ? { u: w } : {}), ...(c ? { u: { a: 0, ...(b !== undefined ? { b } : {}) } } : { u: { a: 0, ...(b !== undefined ? { b } : {}) } }) }
}
export function castOption(c: boolean, b: string | undefined): U {
  return (c ? undefined : { a: 0, ...(b !== undefined ? { b } : {}) }) as U
}
export function eitherSpread(c: boolean, b: string | undefined): readonly U[] {
  return [...(c ? [{ a: 0, ...(b !== undefined ? { b } : {}) }] : [{ a: 1, ...(b !== undefined ? { b } : {}) }])]
}
export function generatedFrom(bs: readonly (string | undefined)[]): readonly U[] {
  return Array.from<string | undefined, U>(bs, (b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))
}
/** The library constrains the type of the argument, so it is related at the constraint first. */
export function frozen(b: string | undefined): Frozen {
  return Object.freeze<Frozen, string>({ u: { a: 0, ...(b !== undefined ? { b } : {}) } })
}
type Frozen = { readonly u: U }
export function pushedFullInParens(b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push(({ a: 0, ...(b !== undefined ? { b } : {}) }))
  return xs
}
export function pushedFullSatisfies(b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push({ a: 0, ...(b !== undefined ? { b } : {}) } satisfies U)
  return xs
}
export function pushedChoiceInParens(c: boolean, b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push((c ? { a: 0, ...(b !== undefined ? { b } : {}) } : { a: 1 }))
  return xs
}
export function joinedInParens(us: readonly U[], b: string | undefined): readonly U[] {
  return us.concat(([{ a: 0, ...(b !== undefined ? { b } : {}) }]))
}
export function pushedInBoth(b: string | undefined): readonly U[] {
  const xs: U[] = []
  xs.push(((({ a: 0, ...(b !== undefined ? { b } : {}) }) satisfies U) satisfies U))
  return xs
}
/** A narrowed value is its variant: its tag is that of the variant, though the record of the variant leaves it out. */
export function narrowedApart(c: boolean, b: string | undefined, p: PairFull): { readonly v: Pair } {
  if (p.k === "y") return { v: p }
  return { v: c ? p : { k: "y", u: { a: 0, ...(b !== undefined ? { b } : {}) } } }
}
/** The tag may be a boolean. */
type Outcome = { readonly ok: true; readonly u: { readonly a: number; readonly b?: string | undefined } } | { readonly ok: false; readonly u: U }
export function booleansApart(c: boolean, b: string | undefined, w: Built): Outcome {
  return c ? { ok: true, u: w } : { ok: false, u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function booleansAlike(c: boolean, b: string | undefined, w: Built): Outcome {
  return c ? { ok: true, u: { a: 0, ...(b !== undefined ? { b } : {}) } } : { ok: false, u: w }
}
