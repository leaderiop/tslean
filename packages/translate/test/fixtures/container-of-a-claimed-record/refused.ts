/** T-P6-225: each exported function uses, through a list, an object, a function or a call, a field that a type predicate adds to a
 * record and that the record its value is stored as does not declare: refused where it is used. `kept` is emitted beside them. */
import { Context, Effect } from "effect"
interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
type A = { readonly _tag: "A"; readonly v: number | undefined }
type U = A | { readonly _tag: "B"; readonly v: number | undefined }
interface Holder { readonly e: Extra }
const isExtra = (b: B): b is Extra => b.v !== 5
const isOptional = (b: B): b is B & { readonly z?: number } => b.v !== 5
const isA = (b: B): b is A => b.v !== 5
const isU = (b: B): b is U => b.v !== 5
const takesList = (xs: readonly Extra[]): number => xs.length
const takesOptional = (xs: readonly { readonly v: number | undefined; readonly z?: number }[]): number => xs[0]?.z ?? 0
const takesHolder = (h: Holder): number => h.e.z
const takesFn = (f: () => Extra): number => f().z
export function kept(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.length } return 0 }
export function list(b: B): number { if (isExtra(b)) { const xs = [b]; return xs[0]?.z ?? 0 } return 0 }
export function listNamed(b: B): number { if (isExtra(b)) { const xs = [b]; const x = xs[0]; return x === undefined ? 0 : x.z } return 0 }
export function listLoop(b: B): number { let n = 0; if (isExtra(b)) for (const x of [b]) n += x.z; return n }
export function listPassed(b: B): number { if (isExtra(b)) { const xs = [b]; return takesList(xs) } return 0 }
export function listPassedInPlace(b: B): number { return isExtra(b) ? takesList([b]) : 0 }
export function listReturned(b: B): readonly Extra[] { if (isExtra(b)) { const xs = [b]; return xs } return [] }
export function listBeside(b: B): number { if (isExtra(b)) { const xs = [{ v: 3, z: 4 }, b]; return xs[0]?.z ?? 0 } return 0 }
export function listNested(b: B): number { if (isExtra(b)) { const xs = [[b]]; return xs[0]?.[0]?.z ?? 0 } return 0 }
export function listOptional(b: B): number { if (isOptional(b)) { const xs = [b]; return xs[0]?.z ?? 1 } return 0 }
export function listOptionalPassed(b: B): number { if (isOptional(b)) { const xs = [b]; return takesOptional(xs) } return 0 }
export function listVariant(b: B): string { if (isA(b)) { const xs = [b]; return xs[0]?._tag ?? "" } return "" }
export function listVariantTest(b: B): boolean { if (isA(b)) { const xs = [b]; return xs[0]?._tag === "A" } return false }
export function listUnion(b: B): string { if (isU(b)) { const xs = [b]; return xs[0]?._tag ?? "" } return "" }
export function tuple(b: B): number { if (isExtra(b)) { const p = [b, 2] as const; return p[0].z } return 0 }
export function object(b: B): number { if (isExtra(b)) { const o = { e: b }; return o.e.z } return 0 }
export function objectNested(b: B): number { if (isExtra(b)) { const o = { i: { e: b } }; const i = o.i; return i.e.z } return 0 }
export function objectPassed(b: B): number { if (isExtra(b)) { const o = { e: b }; return takesHolder(o) } return 0 }
export function objectSpread(b: B): number { if (isExtra(b)) { const c = { ...b, w: 1 }; return c.z } return 0 }
export function objectDestructured(b: B): number { if (isExtra(b)) { const o = { e: b }; const { e: { z } } = o; return z } return 0 }
export function closure(b: B): number { if (isExtra(b)) { const f = () => b; return f().z } return 0 }
export function closureNamed(b: B): number { if (isExtra(b)) { const f = () => b; const c = f(); return c.z } return 0 }
export function closureNull(b: B): number { const f = () => (isExtra(b) ? b : null); return f()?.z ?? 0 }
export function closurePassed(b: B): number { if (isExtra(b)) { const f = () => b; return takesFn(f) } return 0 }
export function closureVariant(b: B): boolean { if (isA(b)) { const f = () => b; return f()._tag === "A" } return false }
export function mapped(xs: readonly B[]): readonly (Extra | null)[] { return xs.map((x) => (isExtra(x) ? x : null)) }
export function mappedMap(b: B): readonly number[] { return isExtra(b) ? [b].map((x) => x.z) : [] }
export function mappedNamed(b: B): readonly number[] { const g = (x: Extra): number => x.z; return isExtra(b) ? [b].map(g) : [] }
export function filtered(xs: readonly B[]): readonly number[] { return xs.filter(isExtra).map((x) => x.z) }
export function found(xs: readonly B[]): number { return xs.find(isExtra)?.z ?? 0 }
export function reduced(b: B): number { if (isExtra(b)) { const xs = [b, b]; return xs.reduce((n, x) => n + x.z, 0) } return 0 }
export function mapValue(b: B): number { if (isExtra(b)) { const m = new Map([["k", b]]); return m.get("k")?.z ?? 0 } return 0 }
export function claimedList(xs: readonly B[]): number { const q = (y: readonly B[]): y is readonly Extra[] => true; return q(xs) ? xs[0]?.z ?? 0 : 0 }
export function claimedPassed(xs: readonly B[]): number { const q = (y: readonly B[]): y is readonly Extra[] => true; return q(xs) ? takesList(xs) : 0 }
export function external(b: B): number { if (isExtra(b)) { const xs = Array.of(b); return xs[0]?.z ?? 0 } return 0 }
export function fnOptional(b: B): number { if (isOptional(b)) { const f = () => b; const g: () => { readonly v: number | undefined; readonly z?: number } = f; return g().z ?? 0 } return 0 }
export function objectOptional(b: B): number { if (isOptional(b)) { const o = { e: b }; const c: { readonly e: { readonly v: number | undefined; readonly z?: number } } = o; return c.e.z ?? 0 } return 0 }
type WX = { readonly _tag: "X"; readonly e: Extra } | { readonly _tag: "Y"; readonly n: number }
const isKinds = (x: boolean | B): x is boolean | Extra => typeof x === "boolean" || x.v !== 5
const K: B = { v: 1 }
export function variantDeclaredField(b: B): number { if (isExtra(b)) { const w: WX = { _tag: "X", e: b }; return w._tag === "X" ? w.e.v ?? 1 : 0 } return 0 }
export function kinds(x: boolean | B): number { if (isKinds(x)) { const xs = [x]; const y = xs[0]; return typeof y === "object" ? y.z : 9 } return 0 }
export function either(b: B, d: Extra): number { const c = isExtra(b) ? b : d; return c.z }
export function yielded(b: B): Effect.Effect<number> { return Effect.gen(function* () { if (isExtra(b)) { const c = yield* Effect.succeed(b); return c.z } return 0 }) }
export function plainObject(b: B): number { if (isExtra(b)) { const r: Record<string, Extra> = { k: b }; return r["k"]?.z ?? 0 } return 0 }
export const ofConstant: number = isExtra(K) ? [K][0]?.z ?? 0 : 0
interface Sizes { readonly size: (xs: readonly Extra[]) => Effect.Effect<number> }
export const SizesTag = Context.Service<Sizes>("test/Sizes")
export function portPassed(b: B): Effect.Effect<number, never, Sizes> { return Effect.gen(function* () { const sizes = yield* SizesTag; if (isExtra(b)) { const xs = [b]; return yield* sizes.size(xs) } return 0 }) }
export function valuesOf(b: B): number { return isExtra(b) ? Object.values({ e: b })[0]?.z ?? 0 : 0 }
interface Whole { readonly v: number; readonly z: number }
type C = { readonly _tag: "C"; readonly v: number }
interface S { readonly _tag: string; readonly v: number | undefined }
type AZ = { readonly _tag: "A"; readonly v: number; readonly z: number }
const isWhole = (b: B): b is Whole => b.v !== undefined
const isC = (b: B): b is C => b.v !== undefined
const isAZ = (s: S): s is AZ => s._tag === "A" && s.v !== undefined
export function changedList(b: B): number { if (isWhole(b)) { const xs = [b]; return xs[0]?.z ?? 9 } return 0 }
export function changedNamed(b: B): number { if (isWhole(b)) { const c = b; return c.z } return 0 }
export function changedObject(b: B): number { if (isWhole(b)) { const o = { e: b }; return o.e.z } return 0 }
export function changedPassed(b: B): number { const g = (x: Whole): number => x.z; return isWhole(b) ? g(b) : 0 }
export function changedReturned(b: B): Whole | null { return isWhole(b) ? b : null }
export function changedListReturned(b: B): readonly Whole[] { return isWhole(b) ? [b] : [] }
export function changedWhole(xs: readonly B[]): number { return xs.every(isWhole) ? xs[0]?.z ?? 9 : 0 }
export function changedVariant(b: B): string { if (isC(b)) { const xs = [b]; return xs[0]?._tag ?? "" } return "" }
export function changedTagged(s: S): number { if (isAZ(s)) { const xs = [s]; return xs[0]?.z ?? 9 } return 0 }
// A callback of a library call is given the elements at the parameter it declares.
interface Opt { readonly v: number | undefined; readonly z?: number }
type WO = { readonly _tag: "X"; readonly e: Opt } | { readonly _tag: "Y"; readonly n: number }
const optZ = (x: Opt): number => x.z ?? 0
const hasZ = (x: Opt): boolean => x.z !== undefined
type List = readonly B[]
type ListX = readonly Extra[]
export function takesMap(b: B): readonly number[] { return isExtra(b) ? [b].map((x: Opt) => x.z ?? 0) : [] }
export function takesNamed(b: B): readonly number[] { return isExtra(b) ? [b].map(optZ) : [] }
export function takesLocal(b: B): readonly number[] { const g = optZ; return isExtra(b) ? [b].map(g) : [] }
export function takesEither(b: B, t: boolean): readonly number[] { return isExtra(b) ? [b].map(t ? optZ : (x: Opt) => x.v ?? 1) : [] }
export function takesCast(b: B): readonly number[] { return isExtra(b) ? [b].map(optZ as (x: Extra) => number) : [] }
export function takesFilter(b: B): number { return isExtra(b) ? [b].filter((x: Opt) => x.z !== undefined).length : 0 }
export function takesFind(b: B): number { return isExtra(b) ? [b].find(hasZ)?.v ?? 1 : 0 }
export function takesSome(b: B): boolean { return isExtra(b) ? [b].some(hasZ) : false }
export function takesReduce(b: B): number { return isExtra(b) ? [b].reduce((n, x: Opt) => n + (x.z ?? 0), 0) : 0 }
export function takesAccumulator(b: B): number { return isExtra(b) ? [b, b].reduce((n: Opt, x) => (n.z === 7 ? x : b)).v ?? 0 : 0 }
export function takesSort(b: B): number { return isExtra(b) ? [b, b].toSorted((p: Opt, q: Opt) => (p.z ?? 0) - (q.z ?? 0)).length : 0 }
export function takesSecond(b: B): number { return isExtra(b) ? [b, b].toSorted((p, q: Opt) => (p.v ?? 0) - (q.z ?? 0)).length : 0 }
export function takesSortGiven(b: B, t: boolean): number { const by: ((p: Opt, q: Opt) => number) | undefined = t ? (p, q) => (p.z ?? 0) - (q.z ?? 0) : undefined; return isExtra(b) ? [b, b].toSorted(by).length : 0 }
export function takesRest(b: B): number { return isExtra(b) ? [b, b].toSorted((...xs: readonly Opt[]) => (xs[0]?.z ?? 0) - (xs[1]?.z ?? 0)).length : 0 }
export function takesFlatMap(b: B): number { return isExtra(b) ? [b].flatMap((x: Opt) => [x.z ?? 0]).length : 0 }
export function takesReceiver(b: B): number { return isExtra(b) ? [b].map((x, i, all: readonly Opt[]) => all[i]?.z ?? 0).length : 0 }
export function takesFiltered(xs: readonly B[]): readonly number[] { return xs.filter(isExtra).map(optZ) }
export function takesEvery(xs: readonly B[]): readonly number[] { return xs.every(isExtra) ? xs.map(optZ) : [] }
export function takesAlias(xs: List): readonly number[] { const q = (y: List): y is ListX => true; return q(xs) ? xs.map(optZ) : [] }
export function takesChain(xs: List | undefined): readonly number[] { const q = (y: List | undefined): y is ListX | undefined => true; return q(xs) ? xs?.map(optZ) ?? [] : [] }
export function takesAdded(b: B): readonly number[] { return isOptional(b) ? [b].map(optZ) : [] }
export function changedTaken(b: B): readonly number[] { return isWhole(b) ? [b].map(optZ) : [] }
export function takesInList(b: B): readonly number[] { return isExtra(b) ? [[b]].map((x: readonly Opt[]) => x[0]?.z ?? 0) : [] }
export function takesInMap(b: B): readonly number[] { return isExtra(b) ? [new Map([["k", b]])].map((x: ReadonlyMap<string, Opt>) => x.get("k")?.z ?? 0) : [] }
export function takesInObject(b: B): readonly number[] { return isExtra(b) ? [{ e: b }].map((x: { readonly e: Opt }) => x.e.z ?? 0) : [] }
export function takesDestructured(b: B): readonly number[] { return isExtra(b) ? [{ e: b }].map(({ e }: { readonly e: Opt }) => e.z ?? 0) : [] }
export function takesInFunction(b: B): readonly number[] { return isExtra(b) ? [() => b].map((x: () => Opt) => x().z ?? 0) : [] }
export function takesInTagged(b: B): readonly number[] { return isExtra(b) ? [{ _tag: "X" as const, e: b }].map((w: WO) => (w._tag === "X" ? w.e.z ?? 0 : 1)) : [] }
export function takesAbsent(b: B): readonly number[] { return isExtra(b) ? [b].map((x: Opt | undefined) => x?.z ?? 0) : [] }
export function takesDefault(b: B): readonly number[] { return isExtra(b) ? [b].map((x: Opt = { v: 1 }) => x.z ?? 0) : [] }
export function takesKinds(b: B): readonly number[] { return isExtra(b) ? [b].map((x: boolean | Opt) => (typeof x === "boolean" ? 1 : x.z ?? 0)) : [] }
export function takesMapped(b: B): readonly number[] { return isExtra(b) ? [b].map((x) => x).map(optZ) : [] }
export function takesFrom(b: B): number { return isExtra(b) ? Array.from([b], (x: Opt) => x.z ?? 0).length : 0 }
export function takesEntry(b: B): number { return isExtra(b) ? Array.from(new Map([["k", b]]), ([, x]: readonly [string, Opt]) => x.z ?? 0).length : 0 }
export function takesEffect(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed(b), (x: Opt) => x.z ?? 0) : Effect.succeed(0) }
export function takesFlatEffect(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.flatMap(Effect.succeed(b), (x: Opt) => Effect.succeed(x.z ?? 0)) : Effect.succeed(0) }
export function takesFailure(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.catch(Effect.map(Effect.fail(b), () => 1), (x: Opt) => Effect.succeed(x.z ?? 0)) : Effect.succeed(0) }
export const takenOfConstant: readonly number[] = isExtra(K) ? [K].map(optZ) : []
export function mapLanding(b: B): number { if (isExtra(b)) { const m = new Map([["k", b]]); const n: ReadonlyMap<string, Opt> = m; return n.get("k")?.z ?? 0 } return 0 }
export function takesInSecondMember(b: B): readonly number[] { return isExtra(b) ? [{ _tag: "X" as const, e: b }].map((w: { readonly _tag: "W"; readonly n: number } | { readonly _tag: "X"; readonly e: Opt }) => (w._tag === "X" ? w.e.z ?? 0 : 1)) : [] }
// Each member of a tuple, and each index field of an array-like object, is handed to the callback.
type Sized = { readonly length: number }
type SizedX = { readonly length: number; readonly 0: Extra }
const isSizedX = (o: Sized): o is SizedX => o.length === 1
type Two = readonly [B, B]
type TwoX = readonly [Extra, Extra]
const isTwoX = (p: Two): p is TwoX => p[0].v !== 5
export function takesFromTuple(b: B): number { return isExtra(b) ? Array.from([b, b] as const, optZ).length : 0 }
export function takesFromLater(b: B): number { return isExtra(b) ? Array.from([null, b] as const, (x: Opt | null) => x?.z ?? 0).length : 0 }
export function takesFromBeside(b: B, d: Extra): number { return isExtra(b) ? Array.from([b, d] as const, optZ).length : 0 }
export function takesFromMixed(b: B): number { return isExtra(b) ? Array.from([b, 1] as const, (x: Opt | number) => (typeof x === "number" ? x : x.z ?? 0)).length : 0 }
export function takesFromRest(b: B): number { return isExtra(b) ? Array.from([b, b] as const, (...xs: readonly (Opt | number)[]) => (typeof xs[0] === "object" ? xs[0].z ?? 0 : 1)).length : 0 }
export function takesFromClaimed(b: B): number { const p: Two = [b, b]; return isTwoX(p) ? Array.from(p, optZ).length : 0 }
export function takesFromAbsent(b: B): number { const p = isExtra(b) ? ([b, b] as const) : undefined; return p === undefined ? 0 : Array.from(p, optZ).length }
export function takesFromGiven(b: B): readonly number[] { return isExtra(b) ? [[b, b] as const].map((x) => Array.from(x, optZ)[0] ?? 0) : [] }
export function takesFromObject(b: B): number { return isExtra(b) ? Array.from({ length: 1, 0: b }, optZ).length : 0 }
export function takesFromObjectAbsent(b: B): number { const o = isExtra(b) ? { length: 2, 0: b } : undefined; return o === undefined ? 0 : Array.from(o, (x: Opt | undefined) => x?.z ?? 0).length }
export function takesFromEleventh(b: B): number { return isExtra(b) ? Array.from({ length: 11, 10: b }, (x: Opt | undefined) => x?.z ?? 0).length : 0 }
export function takesGrouped(b: B): number { return isExtra(b) ? Map.groupBy([b, b] as const, optZ).size : 0 }
export function takesOfTuple(b: B): number { return isExtra(b) ? ([b, 1] as const).map((x: Opt | number) => (typeof x === "number" ? 1 : x.z ?? 0)).length : 0 }
export function claimedIndexTaken(n: number): number { const o: Sized = { length: n }; return isSizedX(o) ? Array.from(o, (x: Extra | undefined) => x?.v ?? 0).length : 0 }
export function claimedIndexCopied(n: number): number { const o: Sized = { length: n }; return isSizedX(o) ? Array.from<Extra | undefined>(o)[0]?.v ?? 0 : 0 }
// A tuple lands in a list, and a record in an object read by key.
type Keyed = Readonly<Record<string, Opt>>
type KeyedNumbers = Readonly<Record<string, number | undefined>>
type Plain = { readonly v: number | undefined }
const isPlainZ = (b: Plain): b is { readonly v: number | undefined; readonly z: number } => b.v !== 5
export function tuplePassed(b: B): number { return isExtra(b) ? takesOptional([b, b] as const) : 0 }
export function tupleTaken(b: B): number { return isExtra(b) ? Array.from([[b, b] as const], (p: readonly Opt[]) => p[0]?.z ?? 0).length : 0 }
export function tupleEffect(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed([b, b] as const), (p: readonly Opt[]) => p[0]?.z ?? 0) : Effect.succeed(0) }
export function keyedDeclared(b: B): number { if (isExtra(b)) { const o = { k: b }; const r: Keyed = o; return r["k"]?.z ?? 0 } return 0 }
export function keyedEffect(b: B): Effect.Effect<number> { return isExtra(b) ? Effect.map(Effect.succeed({ k: b }), (r: Keyed) => r["k"]?.z ?? 0) : Effect.succeed(0) }
export function keyedLacked(b: Plain): Effect.Effect<number> { return isPlainZ(b) ? Effect.map(Effect.succeed(b), (r: KeyedNumbers) => r["z"] ?? 0) : Effect.succeed(0) }
