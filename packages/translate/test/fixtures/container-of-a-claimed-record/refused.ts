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
