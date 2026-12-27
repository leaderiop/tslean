/** T-P6-232: module constants whose initialiser takes a record to a type that says a tag: a cast, or a type predicate. `lied…`: the
 * record has another tag, and the emission checks it. `true…`: it has the tag. `kept…`: the claim is false, and nothing takes the
 * record at the type claimed. The suffix names the form. */

interface S { readonly _tag: string; readonly v: number }
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
/** `W` as a type predicate or a cast says it is: no variant of `U`, so it holds its tag as a literal field. */
interface W { readonly _tag: string; readonly v: number; readonly w: number }
type R = { readonly _tag: "A"; readonly v: number; readonly w: number }
/** No union is told apart by this literal: a reader takes the text the record holds. */
type Other = { readonly _tag: "other"; readonly v: number; readonly w: number }
interface P { readonly ok: boolean; readonly v: number }
type Ok = { readonly ok: true; readonly v: number }
type Result = Ok | { readonly ok: false; readonly v: number }
interface Box { readonly s: W; readonly n: number }
interface BoxR { readonly s: R; readonly n: number }
interface V { readonly v: number }
interface Nil { readonly _tag: string; readonly v: number | null }
type NilA = { readonly _tag: "A"; readonly v: null }

const isA = (s: S): s is A => s.v === 1
const isU = (s: S): s is U => s.v === 1
const isR = (s: W): s is R => s.v === 1
const isMaybeR = (s: W | undefined): s is R | undefined => s === undefined || s.v === 1
const isNilA = (s: Nil): s is NilA => s.v !== 7
const areR = (s: readonly W[]): s is readonly R[] => s.length === 1
const isBoxR = (b: Box): b is BoxR => b.n === 1
const isPairR = (p: readonly [W, number]): p is readonly [R, number] => p[1] === 1
const isKindR = (x: string | W): x is string | R => typeof x === "string" || x.v === 1
const makesR = (f: () => W): f is () => R => true
const makesOneR = (f: (n: number) => W): f is (n: number) => R => true

const tagOfA = (a: A): string => a._tag
const tagOfU = (u: U): string => u._tag
const tagOfR = (r: R): string => r._tag
const tagOfW = (s: W): string => s._tag
const tagOfOther = (o: Other): string => o._tag
const tagOfNilA = (a: NilA): string => a._tag
const tagOfMaybe = (r: R | undefined): string => r?._tag ?? "none"
const tagOfBox = (b: BoxR): string => b.s._tag
const tagOfPair = (p: readonly [R, number]): string => p[0]._tag
const okOf = (r: Result): string => (r.ok ? "yes" : "no")
const vOf = (x: V): number => x.v + 1
const sizeW = (xs: readonly W[]): number => xs.length + 1
const firstA = (xs: readonly A[]): string => {
  for (const x of xs) return x._tag
  return ""
}
const firstR = (xs: readonly R[]): string => {
  for (const x of xs) return x._tag
  return ""
}
const tagAt = (m: ReadonlyMap<string, R>): string => {
  const r = m.get("k")
  return r === undefined ? "none" : r._tag
}

function maybe(s: W): W | undefined {
  return s
}
function asR(s: W): R {
  return s as R
}
function claimed(s: W): R | undefined {
  return isR(s) ? s : undefined
}
function optionalDirectCast(s: W): string {
  return tagOfR(maybe(s) as R) + "."
}
function optionalCast(s: W): string {
  return tagOfMaybe(maybe(s) as R | undefined) + "."
}
function nonNullCast(s: W): string {
  return tagOfR(maybe(s)! as R) + "."
}
function nestedCast(b: Box): string {
  return tagOfBox(b as BoxR) + "."
}
function fieldCast(s: W): string {
  return tagOfBox({ s: s as R, n: 1 }) + "."
}
function tupleCast(s: W): string {
  return tagOfPair([s, 1] as readonly [W, number] as readonly [R, number]) + "."
}
function mapCast(s: W): string {
  return tagAt(new Map<string, W>([["k", s]]) as ReadonlyMap<string, W> as ReadonlyMap<string, R>) + "."
}
function kindCast(s: W): number {
  const y = (s as boolean | W) as boolean | R
  return typeof y === "boolean" ? 0 : y.w + 1
}
function namedCast(s: W): number {
  const c = s as R
  return c.w + c.v
}
function droppedCast(s: W): number {
  s as R
  return 1 + s.w
}
function backCast(s: W): string {
  return tagOfW(s as R as W) + "."
}
function returnedCast(s: W): string {
  return tagOfR(asR(s)) + "."
}
function conditionalCast(s: W): string {
  return tagOfR(s.v === 1 ? (s as R) : { _tag: "A", v: 1, w: 1 }) + "."
}
function ofConditionalCast(s: W): string {
  return tagOfR((s.v === 1 ? s : { _tag: "Z", v: 1, w: 1 }) as R) + "."
}
function callbackCast(s: W): string {
  return firstR([s].map((x) => x as R)) + "."
}
function loopCast(s: W): string {
  for (const x of [s] as readonly R[]) return x._tag + "."
  return ""
}
function assignedCast(s: W): string {
  let c: R = { _tag: "A", v: 1, w: 1 }
  c = s as R
  return c._tag + "."
}
function spreadCast(s: W): string {
  const c: R = { ...(s as R), w: 5 }
  return c._tag + "."
}
function tryCast(s: W): string {
  try { return tagOfR(s as R) + "." } catch { return "caught" }
}
function passedClaim(s: W): string {
  return isR(s) ? tagOfR(s) + "." : "no"
}
function namedClaim(s: W): string {
  if (!isR(s)) return "no"
  const c = s
  return tagOfR(c) + "."
}
function returnedClaim(s: W): string {
  return tagOfMaybe(claimed(s)) + "."
}
function listedClaim(s: W): string {
  return isR(s) ? firstR([s]) + "." : "no"
}
function fieldClaim(s: W): string {
  return isR(s) ? tagOfBox({ s, n: 1 }) + "." : "no"
}
function conditionalClaim(s: W): string {
  return isR(s) ? tagOfR(s.w === 2 ? s : s) + "." : "no"
}
function ofFieldClaim(b: Box): string {
  return isBoxR(b) ? tagOfR(b.s) + "." : "no"
}
function nestedClaim(b: Box): string {
  return isBoxR(b) ? tagOfBox(b) + "." : "no"
}
function tupleClaim(s: W): string {
  const p: readonly [W, number] = [s, 1]
  return isPairR(p) ? tagOfR(p[0]) + "." : "no"
}
function listClaim(s: W): string {
  const xs: readonly W[] = [s]
  return areR(xs) ? firstR(xs) + "." : "no"
}
function loopClaim(s: W): string {
  const xs: readonly W[] = [s]
  if (areR(xs)) { for (const x of xs) return tagOfR(x) + "." } return "no"
}
function kindClaim(s: W): string {
  const x = s as string | W
  if (!isKindR(x)) return "no"
  return typeof x === "string" ? x : tagOfR(x) + "."
}
function changedFieldClaim(s: Nil): string {
  return isNilA(s) ? tagOfNilA(s) + "." : "no"
}
function resultClaim(s: W): string {
  const f = (): W => s
  return makesR(f) ? tagOfR(f()) + "." : "no"
}
function maybeResultClaim(s: W): string {
  const f: (() => W) | undefined = s.w === 2 ? () => s : undefined
  return f !== undefined && makesR(f) ? tagOfR(f()) + "." : "no"
}
function filterClaim(s: W): number {
  return [s].filter(isR).length + 1
}
function findClaim(s: W): number {
  return ([s].find(isR)?.w ?? 0) + 1
}
function spreadClaim(s: W): string {
  if (!isR(s)) return "no"
  const c = { ...s, w: 5 }
  return tagOfR(c) + "."
}
function mergedClaim(s: W): string {
  if (!isR(s)) return "no"
  const c: R = { ...s, ...{ v: 9 } }
  return c._tag + "."
}
function joinedClaim(s: W): string {
  if (!isR(s)) return "no"
  const o: V = { v: 9 }
  const c = { ...s, ...o }
  return tagOfR(c) + "."
}
function claimJoinedAsStored(s: W): string {
  if (!isR(s)) return "no"
  const o: S = { _tag: "A", v: 9 }
  const c = { ...s, ...o }
  return tagOfW(c) + "."
}
function claimTested(s: W): number {
  const o = maybe(s)
  if (!isMaybeR(o)) return 0
  const c = o && o
  return (c?.w ?? 0) + 1
}
function claimNamed(s: W): string {
  if (!isR(s)) return "no"
  const c = s
  return tagOfW(c) + "."
}
function claimAssigned(s: W): string {
  if (!isR(s)) return "no"
  let c = s
  c = s
  return tagOfW(c) + "."
}
function claimDropped(s: W): number {
  if (isR(s)) { s; return 1 + s.w } return 0
}
function claimRead(s: W): number {
  return isR(s) ? s.w + s.v : 0
}
function claimOfTagRead(s: W): string {
  return isR(s) ? s._tag + "." : "no"
}
function claimOfUnionTagRead(s: S): string {
  return isU(s) ? s._tag + "." : "no"
}
function claimOfVariantTagTest(s: S): number {
  return isA(s) ? (s._tag === "A" ? 1 + 1 : 7 + 1) : 0
}
function claimOfChangedFieldTagTest(s: Nil): number {
  return isNilA(s) ? (s._tag === "A" ? 1 + 1 : 7 + 1) : 0
}
function claimAsOther(s: W): number {
  return isR(s) ? vOf(s) : 0
}
function claimOfVariantAsOther(s: S): number {
  return isA(s) ? vOf(s) : 0
}
function claimOfListAsStored(s: W): number {
  const xs: readonly W[] = [s]
  return areR(xs) ? sizeW(xs) : 0
}
function claimOfAnotherField(b: Box): number {
  return isBoxR(b) ? b.n + 1 : 0
}
function claimOfKindRead(s: W): number {
  const x = s as string | W
  if (!isKindR(x)) return 0
  return typeof x === "string" ? 0 : x.w + 1
}
function claimTagGiven(s: W): string {
  if (!isR(s)) return "no"
  const c: R = { ...s, _tag: "A" }
  return c._tag + "."
}
function claimTagGivenLater(s: W): string {
  if (!isR(s)) return "no"
  const c: R = { ...s, ...{ _tag: "A" as const } }
  return c._tag + "."
}
function castNoUnionReads(s: W): string {
  return tagOfOther(s as Other) + "."
}

const sQ: S = { _tag: "Q", v: 1 }
const sA: S = { _tag: "A", v: 1 }
const wQ: W = { _tag: "Q", v: 1, w: 2 }
const wA: W = { _tag: "A", v: 1, w: 2 }
const ofQ = (n: number): W => ({ ...wQ, v: n })
const ofA = (n: number): W => ({ ...wA, v: n })
/** Module constants that hold a function, not module functions. */
const heldQ: (n: number) => W = ofQ
const heldA: (n: number) => W = ofA
const bQ: Box = { s: wQ, n: 1 }
const bA: Box = { s: wA, n: 1 }
const nQ: Nil = { _tag: "Q", v: null }
const nA: Nil = { _tag: "A", v: null }
const pNo: P = { ok: false, v: 1 }
const pOk: P = { ok: true, v: 1 }

// In place: the constant of the task, and what the same rule asks of a list, of a list of lists, of a union and of a boolean tag.
export const liedVariantCast: string = tagOfA(sQ as A)
export const trueVariantCast: string = tagOfA(sA as A)
export const liedUnionCast: string = tagOfU(sQ as A)
export const trueUnionCast: string = tagOfU(sA as A)
export const liedListCast: string = firstA([sQ] as readonly S[] as readonly A[])
export const trueListCast: string = firstA([sA] as readonly S[] as readonly A[])
export const liedListsCast: number = ([[sQ]] as readonly (readonly S[])[] as readonly (readonly A[])[]).length + 1
export const trueListsCast: number = ([[sA]] as readonly (readonly S[])[] as readonly (readonly A[])[]).length + 1
export const liedBooleanCast: string = okOf(pNo as Ok)
export const trueBooleanCast: string = okOf(pOk as Ok)
export const liedReadCast: number = (wQ as R).w + 1
export const trueReadCast: number = (wA as R).w + 1
export const liedVariantClaim: string = isA(sQ) ? tagOfA(sQ) : "no"
export const trueVariantClaim: string = isA(sA) ? tagOfA(sA) : "no"

// Of each function above.
export const liedOptionalDirectCast: string = optionalDirectCast(wQ)
export const trueOptionalDirectCast: string = optionalDirectCast(wA)
export const liedOptionalCast: string = optionalCast(wQ)
export const trueOptionalCast: string = optionalCast(wA)
export const liedNonNullCast: string = nonNullCast(wQ)
export const trueNonNullCast: string = nonNullCast(wA)
export const liedNestedCast: string = nestedCast(bQ)
export const trueNestedCast: string = nestedCast(bA)
export const liedFieldCast: string = fieldCast(wQ)
export const trueFieldCast: string = fieldCast(wA)
export const liedTupleCast: string = tupleCast(wQ)
export const trueTupleCast: string = tupleCast(wA)
export const liedMapCast: string = mapCast(wQ)
export const trueMapCast: string = mapCast(wA)
export const liedKindCast: number = kindCast(wQ)
export const trueKindCast: number = kindCast(wA)
export const liedNamedCast: number = namedCast(wQ)
export const trueNamedCast: number = namedCast(wA)
export const liedDroppedCast: number = droppedCast(wQ)
export const trueDroppedCast: number = droppedCast(wA)
export const liedBackCast: string = backCast(wQ)
export const trueBackCast: string = backCast(wA)
export const liedReturnedCast: string = returnedCast(wQ)
export const trueReturnedCast: string = returnedCast(wA)
export const liedConditionalCast: string = conditionalCast(wQ)
export const trueConditionalCast: string = conditionalCast(wA)
export const liedOfConditionalCast: string = ofConditionalCast(wQ)
export const trueOfConditionalCast: string = ofConditionalCast(wA)
export const liedCallbackCast: string = callbackCast(wQ)
export const trueCallbackCast: string = callbackCast(wA)
export const liedLoopCast: string = loopCast(wQ)
export const trueLoopCast: string = loopCast(wA)
export const liedAssignedCast: string = assignedCast(wQ)
export const trueAssignedCast: string = assignedCast(wA)
export const liedSpreadCast: string = spreadCast(wQ)
export const trueSpreadCast: string = spreadCast(wA)
export const liedTryCast: string = tryCast(wQ)
export const trueTryCast: string = tryCast(wA)
export const liedPassedClaim: string = passedClaim(wQ)
export const truePassedClaim: string = passedClaim(wA)
export const liedNamedClaim: string = namedClaim(wQ)
export const trueNamedClaim: string = namedClaim(wA)
export const liedReturnedClaim: string = returnedClaim(wQ)
export const trueReturnedClaim: string = returnedClaim(wA)
export const liedListedClaim: string = listedClaim(wQ)
export const trueListedClaim: string = listedClaim(wA)
export const liedFieldClaim: string = fieldClaim(wQ)
export const trueFieldClaim: string = fieldClaim(wA)
export const liedConditionalClaim: string = conditionalClaim(wQ)
export const trueConditionalClaim: string = conditionalClaim(wA)
export const liedOfFieldClaim: string = ofFieldClaim(bQ)
export const trueOfFieldClaim: string = ofFieldClaim(bA)
export const liedNestedClaim: string = nestedClaim(bQ)
export const trueNestedClaim: string = nestedClaim(bA)
export const liedTupleClaim: string = tupleClaim(wQ)
export const trueTupleClaim: string = tupleClaim(wA)
export const liedListClaim: string = listClaim(wQ)
export const trueListClaim: string = listClaim(wA)
export const liedLoopClaim: string = loopClaim(wQ)
export const trueLoopClaim: string = loopClaim(wA)
export const liedKindClaim: string = kindClaim(wQ)
export const trueKindClaim: string = kindClaim(wA)
export const liedChangedFieldClaim: string = changedFieldClaim(nQ)
export const trueChangedFieldClaim: string = changedFieldClaim(nA)
export const liedResultClaim: string = resultClaim(wQ)
export const trueResultClaim: string = resultClaim(wA)
export const liedMaybeResultClaim: string = maybeResultClaim(wQ)
export const trueMaybeResultClaim: string = maybeResultClaim(wA)
export const liedConstantResultClaim: string = makesOneR(heldQ) ? tagOfR(heldQ(1)) + "." : "no"
export const trueConstantResultClaim: string = makesOneR(heldA) ? tagOfR(heldA(1)) + "." : "no"
export const liedFilterClaim: number = filterClaim(wQ)
export const trueFilterClaim: number = filterClaim(wA)
export const liedFindClaim: number = findClaim(wQ)
export const trueFindClaim: number = findClaim(wA)
export const liedSpreadClaim: string = spreadClaim(wQ)
export const trueSpreadClaim: string = spreadClaim(wA)
export const liedMergedClaim: string = mergedClaim(wQ)
export const trueMergedClaim: string = mergedClaim(wA)
export const liedJoinedClaim: string = joinedClaim(wQ)
export const trueJoinedClaim: string = joinedClaim(wA)
export const keptClaimJoinedAsStored: string = claimJoinedAsStored(wQ)
export const trueClaimJoinedAsStored: string = claimJoinedAsStored(wA)
export const keptClaimTested: number = claimTested(wQ)
export const trueClaimTested: number = claimTested(wA)
export const keptClaimNamed: string = claimNamed(wQ)
export const trueClaimNamed: string = claimNamed(wA)
export const keptClaimAssigned: string = claimAssigned(wQ)
export const trueClaimAssigned: string = claimAssigned(wA)
export const keptClaimDropped: number = claimDropped(wQ)
export const trueClaimDropped: number = claimDropped(wA)
export const keptClaimRead: number = claimRead(wQ)
export const trueClaimRead: number = claimRead(wA)
export const keptClaimOfTagRead: string = claimOfTagRead(wQ)
export const trueClaimOfTagRead: string = claimOfTagRead(wA)
export const keptClaimOfUnionTagRead: string = claimOfUnionTagRead(sQ)
export const trueClaimOfUnionTagRead: string = claimOfUnionTagRead(sA)
export const keptClaimOfVariantTagTest: number = claimOfVariantTagTest(sQ)
export const trueClaimOfVariantTagTest: number = claimOfVariantTagTest(sA)
export const keptClaimOfChangedFieldTagTest: number = claimOfChangedFieldTagTest(nQ)
export const trueClaimOfChangedFieldTagTest: number = claimOfChangedFieldTagTest(nA)
export const keptClaimAsOther: number = claimAsOther(wQ)
export const trueClaimAsOther: number = claimAsOther(wA)
export const keptClaimOfVariantAsOther: number = claimOfVariantAsOther(sQ)
export const trueClaimOfVariantAsOther: number = claimOfVariantAsOther(sA)
export const keptClaimOfListAsStored: number = claimOfListAsStored(wQ)
export const trueClaimOfListAsStored: number = claimOfListAsStored(wA)
export const keptClaimOfAnotherField: number = claimOfAnotherField(bQ)
export const trueClaimOfAnotherField: number = claimOfAnotherField(bA)
export const keptClaimOfKindRead: number = claimOfKindRead(wQ)
export const trueClaimOfKindRead: number = claimOfKindRead(wA)
export const keptClaimTagGiven: string = claimTagGiven(wQ)
export const trueClaimTagGiven: string = claimTagGiven(wA)
export const keptClaimTagGivenLater: string = claimTagGivenLater(wQ)
export const trueClaimTagGivenLater: string = claimTagGivenLater(wA)
// No union has the record: its type says the constant all the same.
export const liedNoUnionCast: string = castNoUnionReads(wQ)
export const liedNoUnionOtherCast: string = castNoUnionReads(wA)
