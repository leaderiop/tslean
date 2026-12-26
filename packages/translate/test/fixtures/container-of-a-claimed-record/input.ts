/** T-P6-225: a list, an object, a function or a call that holds a record which a type predicate claims has more fields. The program
 * uses only the fields the record is stored with: each is emitted, and gives Node's value. A predicate is false of the value 5, and
 * its claim is false of every other. */
import { Effect } from "effect"
export interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
export interface S { readonly _tag: string; readonly v: number | undefined }
type W = { readonly _tag: "X"; readonly e: B } | { readonly _tag: "Y"; readonly n: number }
export interface Chain { readonly b: B; readonly next: Chain | null }
interface ChainX { readonly b: Extra; readonly next: ChainX | null }
const isChainX = (n: Chain): n is ChainX => true
export interface Longer { readonly v: number | undefined; readonly n: number }
interface Longest { readonly v: number | undefined; readonly n: number; readonly z: number }
const isLongest = (l: Longer): l is Longest => l.v !== 5
const isLongestB = (b: B): b is Longest => b.v !== 5
const isKinds = (x: boolean | B): x is boolean | Extra => typeof x === "boolean" || x.v !== 5
const isMaybe = (b: B | undefined): b is Extra | undefined => b === undefined || b.v !== 5
const isExtra = (b: B): b is Extra => b.v !== 5
const isAdded = (b: B): b is B & { readonly z: number } => b.v !== 5
const isOptional = (b: B): b is B & { readonly z?: number } => b.v !== 5
const isA = (b: B): b is A => b.v !== 5
const isU = (s: S): s is U => s.v !== 5
const total = (xs: readonly B[]): number => { let n = 0; for (const x of xs) n += x.v ?? 1; return n }
// A list.
export function list(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.length } return 0 }
export function listAdded(b: B): number { if (isAdded(b)) { const xs = [b, b]; return xs[1]?.v ?? 1 } return 0 }
export function listOptional(b: B): number { if (isOptional(b)) { const xs = [b]; return xs[0]?.v ?? 1 } return 0 }
export function listVariant(b: B): number { if (isA(b)) { const xs = [b]; return xs[0]?.v ?? 1 } return 0 }
export function listUnion(s: S): string { if (isU(s)) { const xs = [s]; return xs[0]?._tag ?? "" } return "" }
export function listInPlace(b: B): number { return isExtra(b) ? [b].length : 0 }
export function listLoop(b: B, d: B): number { let n = 0; if (isExtra(b) && isExtra(d)) for (const x of [b, d]) n += x.v ?? 1; return n }
export function listLoopHeld(b: B): number { let n = 0; if (isExtra(b)) for (const x of [b, b]) { const ys = [x]; n += ys.length } return n }
export function listPassed(b: B, d: B): number { return isExtra(b) ? total([b, d]) : 0 }
export function listNamedPassed(b: B): number { if (isExtra(b)) { const xs = [b]; return total(xs) } return 0 }
export function listReturned(b: B): readonly B[] { if (isExtra(b)) { const xs = [b]; return xs } return [] }
export function listBeside(b: B): number { if (isExtra(b)) { const xs = [{ v: 3, z: 4 }, b]; return (xs[0]?.v ?? 1) + (xs[1]?.v ?? 1) } return 0 }
export function listNull(b: B): number { if (isExtra(b)) { const xs = [b, null]; return xs.length } return 0 }
export function listKinds(b: B): number { if (isExtra(b)) { const xs = [b, true]; const x = xs[0]; return typeof x === "object" ? x.v ?? 1 : 9 } return 0 }
export function listSpread(b: B): number { if (isExtra(b)) { const xs = [b]; const ys = [...xs, ...xs]; return ys.length + total(ys) } return 0 }
export function listAssigned(b: B, d: B): number { if (isExtra(b) && isExtra(d)) { let xs = [b]; if (d.v === 1) xs = [d, b]; return total(xs) } return 0 }
export function listAssignedTrue(b: B, t: boolean): number { if (isExtra(b)) { let xs = [b]; if (t) xs = [{ v: 2, z: 3 }]; return total(xs) } return 0 }
export function listEither(b: B, t: boolean): number { if (isExtra(b)) { const xs = t ? [b] : [b, b]; return xs.length } return 0 }
export function listNested(b: B): number { if (isExtra(b)) { const xs = [[b], [b, b]]; return total(xs[1] ?? []) } return 0 }
export function tuple(b: B): number { if (isExtra(b)) { const p: readonly [B, number] = [b, 2]; return (p[0].v ?? 1) + p[1] } return 0 }
export function tupleConst(b: B): number { if (isExtra(b)) { const p = [b, 2] as const; return (p[0].v ?? 1) + p[1] } return 0 }
export function tupleBeside(b: B): number { if (isExtra(b)) { const d: Extra = { v: 3, z: 4 }; const p = [b, d] as const; return (p[0].v ?? 1) + p[1].z } return 0 }
export function listOfTuples(b: B): number { let n = 0; if (isExtra(b)) { const d: Extra = { v: 3, z: 4 }; const xs = [[b, d] as const]; for (const p of xs) n += (p[0].v ?? 1) + p[1].z } return n }
export function listCast(b: B): number { if (isExtra(b)) { const xs = [b] as readonly (Extra | null)[]; return xs.length } return 0 }
export function listOfTwo(l: Longer, b: B): number { if (isLongest(l) && isLongestB(b)) { const xs = [l, b]; return xs.length + total(xs) } return 0 }
// An object.
export function object(b: B): number { if (isExtra(b)) { const o = { e: b, n: 1 }; return (o.e.v ?? 1) + o.n } return 0 }
export function objectNested(b: B): number { if (isExtra(b)) { const o = { i: { e: b } }; const i = o.i; return i.e.v ?? 1 } return 0 }
export function objectList(b: B): number { if (isExtra(b)) { const o = { xs: [b] }; return o.xs.length } return 0 }
export function objectInList(b: B): number { if (isExtra(b)) { const xs = [{ e: b }]; return xs[0]?.e.v ?? 1 } return 0 }
export function objectSpread(b: B): number { if (isExtra(b)) { const c = { ...b, w: 1 }; return c.w + (c.v ?? 1) } return 0 }
export function objectOfSpread(b: B): number { if (isExtra(b)) { const o = { e: b }; const c = { ...o, w: 1 }; return c.w + (c.e.v ?? 1) } return 0 }
export function objectDestructured(b: B): number { if (isExtra(b)) { const { e } = { e: b }; return e.v ?? 1 } return 0 }
export function objectCopied(b: B): number { if (isExtra(b)) { const o = { ...b }; return o.v ?? 1 } return 0 }
// A function, and its call.
export function closure(b: B): number { if (isExtra(b)) { const f = () => b; return f().v ?? 0 } return 0 }
export function closureBlock(b: B, t: boolean): number { if (isExtra(b)) { const f = (n: number) => { if (n > 1) return b; const c = b; return c }; const r = f(t ? 1 : 2); return r.v ?? 1 } return 0 }
export function closureList(b: B): number { if (isExtra(b)) { const f = () => [b]; return f().length } return 0 }
export function closureNull(b: B): number { const f = () => (isExtra(b) ? b : null); return f()?.v ?? 1 }
export function closurePassed(b: B): number { if (isExtra(b)) { const f = () => b; return total([f()]) } return 0 }
// A library call that keeps the elements, or takes what its callback gives.
export function mapped(xs: readonly B[]): readonly (B | null)[] { return xs.map((x) => (isExtra(x) ? x : null)) }
export function mappedFilter(xs: readonly B[]): number { return xs.map((x) => (isExtra(x) ? x : null)).filter((x) => x !== null).length }
export function mappedFind(xs: readonly B[]): number { return xs.map((x) => (isExtra(x) ? x : undefined)).find((x) => x !== undefined)?.v ?? 1 }
export function mappedMap(b: B): readonly number[] { return isExtra(b) ? [b].map((x) => x.v ?? 1) : [] }
export function mappedSelf(b: B): readonly B[] { return isExtra(b) ? [b].map((x) => x) : [] }
export function filtered(xs: readonly B[]): number { return xs.filter(isExtra).length }
export function filteredMap(xs: readonly B[]): readonly number[] { return xs.filter(isExtra).map((x) => x.v ?? 1) }
export function found(xs: readonly B[]): number { return xs.find(isExtra)?.v ?? 1 }
export function concatenated(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.concat([b]).length } return 0 }
export function sliced(b: B): number { if (isExtra(b)) { const xs = [b, b]; return total(xs.slice(1)) } return 0 }
export function reduced(b: B): number { if (isExtra(b)) { const xs = [b, b]; return xs.reduce((n, x) => n + (x.v ?? 1), 0) } return 0 }
export function anyOf(b: B): boolean { if (isExtra(b)) { const xs = [b]; return xs.some((x) => x.v === 1) } return false }
export function mapValue(b: B): number { if (isExtra(b)) { const m = new Map([["k", b]]); return m.get("k")?.v ?? 1 } return 0 }
export function ofArguments(b: B): number { if (isExtra(b)) { const xs = Array.of(b, b); return xs.length + total(xs) } return 0 }
export function placed(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.findIndex((x) => x.v === 1) } return 0 }
export function fromArguments(b: B): number { return isExtra(b) ? total(Array.from([b])) : 0 }
export function lastOf(xs: readonly B[]): number { return xs.toReversed().findLast(isExtra)?.v ?? 1 }
// A list that a predicate claims holds more.
export function claimedList(xs: readonly B[]): number { const q = (y: readonly B[]): y is readonly Extra[] => y.length > 0; return q(xs) ? xs.length + (xs[0]?.v ?? 1) : 0 }
export function claimedNested(h: { readonly b: B }): number { const q = (y: { readonly b: B }): y is { readonly b: Extra } => true; if (q(h)) { const c = h; return c.b.v ?? 1 } return 0 }
export function claimedEvery(xs: readonly B[]): number { return xs.every(isExtra) ? xs.length + total(xs) : 0 }
export function claimedChain(n: Chain): number { if (isChainX(n)) { const xs = [n]; return xs.length + (n.next?.b.v ?? 1) } return 0 }
// A variant of a union, a union of kinds, a value that may be absent.
export function variant(b: B): number { if (isExtra(b)) { const w: W = { _tag: "X", e: b }; return w._tag === "X" ? w.e.v ?? 1 : 9 } return 0 }
export function variantInList(b: B): number { if (isExtra(b)) { const xs = [{ _tag: "X" as const, e: b }]; const x = xs[0]; return x !== undefined && x._tag === "X" ? x.e.v ?? 1 : 9 } return 0 }
export function kinds(x: boolean | B): number { if (isKinds(x)) { const xs = [x]; const y = xs[0]; return typeof y === "object" ? y.v ?? 1 : 9 } return 0 }
export function kindsReturned(x: boolean | B): boolean | B { return isKinds(x) ? x : false }
export function kindsBoth(x: boolean | B): number { if (isKinds(x)) { const c = x && x; return typeof c === "boolean" ? 9 : c.v ?? 1 } return 0 }
export function kindsField(b: B, t: boolean): number { if (isExtra(b)) { const o = { e: t ? b : false }; return typeof o.e === "boolean" ? 9 : o.e.v ?? 1 } return 0 }
export function maybe(b: B | undefined): number { if (isMaybe(b)) { const o = { e: b }; const f = () => b; return (o.e?.v ?? 1) + (f()?.v ?? 2) } return 0 }
// A branch that has the field beside one that does not: both are the record they share.
export function either(b: B, t: boolean): number { const d = { v: 4, z: 6 }; const c = isExtra(b) ? b : d; return t ? c.v ?? 1 : d.z }
export function mappedEither(xs: readonly B[]): readonly number[] { return xs.map((x) => (isExtra(x) ? x : { v: 1, z: 2 })).map((x) => x.v ?? 1) }
export function defaulted(b: B): number { if (isExtra(b)) { const xs = [b]; const [x = { v: 1, z: 2 }] = xs; return x.v ?? 1 } return 0 }
// Merged spreads.
export function merged(b: B): number { if (isExtra(b)) { const o = { ...{ e: b }, ...{ n: 1 } }; return (o.e.v ?? 1) + o.n } return 0 }
export function spreadCall(b: B): number { if (isExtra(b)) { const f = () => b; const q = { ...f(), z: 3 }; return q.z + (q.v ?? 1) } return 0 }
// A claim about a constant.
const K: B = { v: 1 }
export const ofConstant: number = isExtra(K) ? [K].length : 0
export function ofConstantRead(t: boolean): number { return t && isExtra(K) ? [K].length : 0 }
// A claim that also changes the type of a field the record has: the value is taken to what is claimed, without the field it lacks.
interface Whole { readonly v: number; readonly z: number }
export interface Pair { readonly b: B; readonly v: number | undefined }
interface PairWhole { readonly b: Whole; readonly v: number | undefined }
interface PairMore { readonly b: Whole; readonly v: number; readonly y: number }
type C = { readonly _tag: "C"; readonly v: number }
type D = C | { readonly _tag: "D"; readonly n: number }
type AZ = { readonly _tag: "A"; readonly v: number; readonly z: number }
type UZ = AZ | { readonly _tag: "B"; readonly v: number }
export const D0: D = { _tag: "D", n: 1 }
export const UZ0: UZ = { _tag: "B", v: 1 }
const isWhole = (b: B): b is Whole => b.v !== undefined
const isPairWhole = (p: Pair): p is PairWhole => p.b.v !== undefined
const isPairMore = (p: Pair): p is PairMore => p.b.v !== undefined && p.v !== undefined
const isC = (b: B): b is C => b.v !== undefined
const isAZ = (s: S): s is AZ => s._tag === "A" && s.v !== undefined
export function changedList(b: B): number { if (isWhole(b)) { const xs = [b]; return xs.length + (xs[0]?.v ?? 9) } return 0 }
export function changedListBack(b: B): readonly B[] { if (isWhole(b)) { const xs = [b]; return xs } return [] }
export function changedListPassed(b: B): number { if (isWhole(b)) { const xs = [b]; return total(xs) } return 0 }
export function changedBeside(b: B): number { if (isWhole(b)) { const xs = [b, { v: 1, z: 2 }]; return (xs[0]?.v ?? 0) + (xs[1]?.v ?? 0) } return 0 }
export function changedObject(b: B): number { if (isWhole(b)) { const o = { i: { xs: [b] }, e: b }; return (o.i.xs[0]?.v ?? 9) + o.e.v } return 0 }
export function changedClosure(b: B): number { if (isWhole(b)) { const f = () => b; return f().v } return 0 }
export function changedNamed(b: B): number { if (isWhole(b)) { const c = b; return c.v } return 0 }
export function changedReturned(b: B): B { return isWhole(b) ? b : { v: 3 } }
export function changedBranch(b: B): number { const c = isWhole(b) ? b : null; return c === null ? 7 : c.v }
export function changedAssigned(b: B, d: B): number { if (isWhole(b) && isWhole(d)) { let c = b; if (d.v > b.v) c = d; return c.v } return 0 }
export function changedSpread(b: B): number { if (isWhole(b)) { const c = { ...b, w: 1 }; return c.v + c.w } return 0 }
export function changedLoop(b: B): number { let n = 0; if (isWhole(b)) for (const x of [b, b]) n += x.v; return n }
export function changedElement(xs: readonly B[]): number { if (xs[0] !== undefined && isWhole(xs[0])) { const ys = [xs[0]]; return ys[0]?.v ?? 9 } return 0 }
export function changedFilter(xs: readonly B[]): readonly number[] { return xs.filter(isWhole).map((x) => x.v) }
export function changedEvery(xs: readonly B[]): number { if (xs.every(isWhole)) { const ys = xs; return ys.length + (ys[0]?.v ?? 9) } return 0 }
export function changedInside(p: Pair): number { if (isPairWhole(p)) { const xs = [p]; return xs[0]?.b.v ?? 9 } return 0 }
export function changedBoth(p: Pair): number { if (isPairMore(p)) { const o = { p }; return o.p.b.v + o.p.v } return 0 }
export function changedVariant(b: B): number { if (isC(b)) { const xs = [b]; return xs[0]?.v ?? 9 } return 0 }
export function changedTagged(s: S): string { if (isAZ(s)) { const f = () => s; return f()._tag } return "" }
export function changedTagTest(s: S): boolean { if (isAZ(s)) { const xs = [s]; return xs[0]?._tag === "A" } return false }
type AP = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "P"; readonly n: number }
const ofPlain = (p: AP): number => (p._tag === "A" ? p.v : p.n)
export function changedTagLanding(s: S): number { if (isAZ(s)) { const f = () => s; return ofPlain(f()) } return 0 }
interface OV { readonly v: number | undefined; readonly k?: B }
interface OVZ { readonly v: number; readonly k?: Extra; readonly z: number }
const isOVZ = (o: OV): o is OVZ => o.v !== undefined
const totalOV = (o: OV): number => (o.k?.v ?? 1) + (o.v ?? 2)
export function changedOptional(b: B): number { const o: OV = { v: b.v, k: b }; if (isOVZ(o)) { const f = () => o; return (f().k?.v ?? 1) + f().v + totalOV(f()) } return 0 }
export function changedAbsent(b: B): number { const o: OV = { v: b.v }; if (isOVZ(o)) { const xs = [o]; return xs[0]?.k === undefined ? 7 : 8 } return 0 }
// Two records of one shape that hold different ones, and a list declared to hold a union of kinds.
export function objectsOfTwo(b: B, l: Longer): number { if (isLongestB(b) && isLongest(l)) { const o = { q: b }; const p = { q: l }; return (o.q.v ?? 1) + p.q.n } return 0 }
export function listOfKinds(b: B): number { if (isExtra(b)) { let xs: readonly (boolean | Extra)[] = [b]; if (b.v === 1) xs = [true]; const ys = [xs]; const y = ys[0]?.[0]; return typeof y === "object" ? y.v ?? 1 : 9 } return 0 }
// A callback that declares its own parameter, one that asks for no added field.
interface V { readonly v: number | undefined }
interface Opt { readonly v: number | undefined; readonly z?: number }
const valueOf = (x: V): number => x.v ?? 1
const optional = (x: Opt): number => x.z ?? 0
export function takesValue(b: B): readonly number[] { return isExtra(b) ? [b].map((x: { readonly v: number | undefined }) => x.v ?? 1) : [] }
export function takesValueNamed(xs: readonly B[]): readonly number[] { return xs.filter(isExtra).map(valueOf) }
export function takesClaimed(b: B): readonly number[] { return isExtra(b) ? [b].map((x: Extra) => x.v ?? 1) : [] }
export function takesValueInside(b: B): readonly number[] { return isExtra(b) ? [{ e: b }].map(({ e }: { readonly e: V }) => e.v ?? 1) : [] }
export function takesValueChanged(b: B): readonly number[] { return isWhole(b) ? [b].map(valueOf) : [] }
export function takesOwn(b: B): readonly number[] { return isExtra(b) ? [{ v: b.v, z: 2 }].map(optional) : [] }
export function takesOwnBeside(b: B): readonly number[] { return isExtra(b) ? [b].map((x) => x.v ?? 1).concat([{ v: 1, z: 2 }].map(optional)) : [] }
export function takesValueEffect(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed(b), (x: B) => x.v ?? 1) : Effect.succeed(0) }
export function takesFailure(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.catch(Effect.map(Effect.fail(b), () => 1), (x) => Effect.succeed(x.v ?? 1)) : Effect.succeed(0) }
// The result of the callback of an Effect row is of the type the callback gives, not of the one its body is read at.
const next = (n: number): number => { if (n > 100) throw new Error("large"); return n + 1 }
export function effectMapped(b: B): Effect.Effect<B | null> { return Effect.map(Effect.succeed(b), (x) => (isExtra(x) ? x : null)) }
export function effectMappedTwice(b: B): Effect.Effect<number> { return Effect.map(Effect.map(Effect.succeed(b), (x) => (isExtra(x) ? x : null)), (y) => y?.v ?? 1) }
export function effectYielded(b: B): Effect.Effect<number> { return Effect.gen(function* () { const y = yield* Effect.map(Effect.succeed(b), (x) => (isExtra(x) ? x : null)); return y?.v ?? 1 }) }
export function effectIgnored(b: B): Effect.Effect<B | null> { return Effect.map(Effect.succeed(1), () => (isExtra(b) ? b : null)) }
export function effectChanged(b: B): Effect.Effect<B | null> { return Effect.map(Effect.succeed(b), (x) => (isWhole(x) ? x : null)) }
export function effectKinds(b: B): Effect.Effect<boolean | B> { return Effect.map(Effect.succeed(b), (x) => (isExtra(x) ? x : false)) }
export function effectWidened(b: B): Effect.Effect<number | undefined> { return Effect.map(Effect.succeed(b), (x): number | undefined => next(x.v ?? 1)) }
export function effectFlatWidened(b: B): Effect.Effect<number | undefined> { return Effect.flatMap(Effect.succeed(b), (x): Effect.Effect<number | undefined> => Effect.succeed(x.v ?? 1)) }
const computed = (n: number): Effect.Effect<number> => Effect.succeed(n)
export function effectFlatChannel(b: B): Effect.Effect<number, string> { return Effect.flatMap(Effect.succeed(b), (x): Effect.Effect<number, string> => computed(x.v ?? 1)) }
// The members of a tuple and the index fields of an array-like object, given to a callback that asks for no added field.
type Sized = { readonly length: number }
type SizedX = { readonly length: number; readonly 0: Extra }
const isSizedX = (o: Sized): o is SizedX => o.length === 1
export function fromTuple(b: B): number { return isExtra(b) ? Array.from([b, b] as const, (x) => x.v ?? 1).length : 0 }
export function fromTupleTaken(b: B): number { return isExtra(b) ? Array.from([b, b] as const, valueOf).length : 0 }
export function fromTupleChanged(b: B): number { return isWhole(b) ? Array.from([b, b] as const, (x) => x.v).length : 0 }
export function fromTupleCopied(b: B): number { return isExtra(b) ? Array.from([b, b] as const).length : 0 }
export function fromTuples(b: B): number { return isExtra(b) ? Array.from([[b, b] as const], (p: readonly B[]) => p.length).length : 0 }
export function fromObject(b: B): number { return isExtra(b) ? Array.from({ length: 1, 0: b }, (x) => x.v ?? 1).length : 0 }
export function fromObjectOther(b: B, d: Extra): number { if (isExtra(b)) { const o = { length: 1, 0: d, e: b }; return Array.from(o, (x: Opt | undefined) => (x === undefined ? 0 : optional(x))).length } return 0 }
export function fromObjectIgnored(n: number): number { const o: Sized = { length: n }; return isSizedX(o) ? Array.from(o, () => 1).length : 0 }
export function fromIndex(b: B): number { return isExtra(b) ? Array.from([b, b] as const, (x: V, i: number | Opt) => (typeof i === "number" ? i : i.z ?? 0)).length : 0 }
export function fromGrouped(b: B): number { return isExtra(b) ? Map.groupBy([b, b] as const, valueOf).size : 0 }
// A function that is stored is handed nothing.
export function fromStored(b: B): number { if (isExtra(b)) { const f = (n: number) => b; const g = (n: number) => b; return [f].concat(g).length } return 0 }
export function fromStoredRest(b: B): number { if (isExtra(b)) { const f = (n: number) => b; const g = (n: number) => b; return Array.of(f, g).length } return 0 }
// In each part of a statement.
const checked = (n: number): number => { if (n > 1) throw new Error("big"); return n }
export function inCase(b: B): number { if (isExtra(b)) switch (b.v) { case 1: { const xs = [b, b]; return total(xs) } default: return 7 } return 0 }
export function inDefault(b: B): number { if (isExtra(b)) switch (b.v) { case 1: return 7; default: { const xs = [b, b]; return total(xs) } } return 0 }
export function inScrutinee(b: B): number { if (isExtra(b)) switch ([b].length) { case 1: return 4; default: return 7 } return 0 }
export function inTry(b: B): number { if (isExtra(b)) { try { const xs = [b]; return checked(total(xs)) } catch { return 9 } } return 0 }
export function inHandler(b: B): number { if (isExtra(b)) { try { return checked(b.v ?? 1) } catch { const xs = [b, b]; return total(xs) } } return 0 }
export function inFinally(b: B): number { let n = 0; if (isExtra(b)) { try { n = checked(b.v ?? 1) } catch { n = 3 } finally { const xs = [b]; n += total(xs) } } return n }
export function inWhile(b: B): number { let n = 0; if (isExtra(b)) while (n < [b, b].length) n += [b].length; return n }
export function inUpdate(b: B): number { let n = 0; if (isExtra(b)) for (let i = [b].length; i < 4; i += [b].length) n += i; return n }
export function inThrow(b: B): number { if (isExtra(b)) { try { throw new Error([b].length === 1 ? "a" : "b") } catch { return 2 } } return 0 }
