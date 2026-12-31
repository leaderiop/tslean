/** What stays refused (T-P6-265): an intersection with more than `{}`, and an argument with no value but a nil. */
interface Box<T> { readonly f?: T }
interface Own<T> { readonly g?: T }
interface Beside<T> { readonly f?: T | "x" }
interface Either<A, B> { readonly e?: A | B }
type Narrow<T> = Own<T> & { readonly g?: string }
const putNull = <T>(x: T): number => { const b: Box<T> = { f: x }; return b.f === null ? 1 : 0 }
const putUndefined = <T>(x: T): number => { const b: Box<T> = { f: x }; return b.f === null ? 1 : 0 }
const beside = <T>(x: T): number => { const b: Beside<T> = { f: x }; return b.f === null ? 1 : 0 }
const more = <T>(x: T & { readonly z: number }): number => x.z
const anyObject = <T>(x: T & object): number => (x === undefined ? 0 : 1)
const never = <T>(x: readonly NonNullable<T>[], y: T): number => (y === null ? x.length : 0)
/** `Own` is named here alone, so its records are made in an instance. */
const own = <T>(x: T): number => { const b: Own<T> = { g: x }; return b.g === undefined ? 0 : 1 }
const either = <A, B>(x: A, y: B, first: boolean): number => { const b: Either<A, B> = { e: first ? x : y }; return b.e === null ? 1 : 0 }
const taken = <A, B>(o: Either<A, B>, x: A, y: B): number => (x === null || y === null || o === undefined ? 0 : 1)
const something = <T>(x: NonNullable<T>, y: T): number => (y === null ? 0 : x === y ? 1 : 2)
const narrow = <T>(x: Narrow<T>, y: T): number => (y === null ? 0 : x.g === undefined ? 1 : 2)

export const onlyNull = (): number => putNull(null)
export const onlyUndefined = (): number => putUndefined(undefined)
export const onlyBeside = (): number => beside<string | null>(null)
export const onlyMore = (): number => more<{ readonly n: number }>({ n: 1, z: 2 })
export const onlyObject = (): number => anyObject<{ readonly n: number } | null>({ n: 1 })
export const onlyNil = (xs: readonly never[]): number => never<null>(xs, null)
export const ownText = (x: string | null): number => own(x)
export const ownUndefined = (x: string | undefined): number => own(x)
export const onlyEither = (x: string | null, y: number | null): number => either(x, y, true)
export const onlySomething = (y: unknown): number => something<unknown>(1, y)
export const narrowed = (x: { readonly g?: string }, y: string | undefined): number => narrow<string | undefined>(x, y)
export const onlyTaken = (x: string | null, y: number | null): number => taken({ e: 1 }, x, y)
export const plainNumber = (x: number & {}, y: boolean & {}): number => (y ? x : 0)
export const besideLiteral = (x: 1 | (number & {})): number => x
/* A mapped type over a type parameter lists no properties, and is no `{}`: the fields of its argument would be lost. */
interface N { readonly n: number }
interface Z { readonly z: number }
const partial = <T, V>(x: T & Partial<V>): T & Partial<V> => x
const required = <T, V>(x: T & Required<V>): T & Required<V> => x
const readonlyOf = <T, V>(x: T & Readonly<V>): T & Readonly<V> => x
const recordOf = <T, K extends string>(x: T & Record<K, number>): T & Record<K, number> => x
const pick = <T, V, K extends keyof V>(x: T & Pick<V, K>): T & Pick<V, K> => x
const omit = <T, V, K extends keyof V>(x: T & Omit<V, K>): T & Omit<V, K> => x
const ownMapped = <T, V>(x: T & { readonly [P in keyof V]: V[P] }): T & { readonly [P in keyof V]: V[P] } => x
interface Holds<T> { readonly held: T }
const boxed = <T, V>(x: Holds<T & Partial<V>>): number => (x === undefined ? 0 : 1)
export const onlyMapped = (k: number): number => {
  const v = { n: 1, z: k }
  return (partial<N, Z>(v).z ?? 0) + required<N, Z>(v).z + readonlyOf<N, Z>(v).z + recordOf<N, "z">(v).z + pick<N, Z, "z">(v).z + omit<N, Z & N, "n">(v).z + ownMapped<N, Z>(v).z + boxed<N, Z>({ held: v })
}
/* A field whose nil the checker cannot take away hides it. */
export const noInferNull = (b: { readonly g?: NoInfer<N | null> }): boolean => b.g === undefined
export const noInferUndefined = (b: { readonly g?: NoInfer<N | undefined> }): boolean => b.g === undefined
interface Inner<T> { readonly h?: NoInfer<T> }
interface InnerNull<T> { readonly i?: NoInfer<T | null> }
const inner = <T>(b: Inner<T>, _w: T): boolean => b.h === undefined
const innerNull = <T>(b: InnerNull<T>, _w: T): boolean => b.i === undefined
export const onlyInner = (): boolean => inner<string | null>({}, "a") && inner<string | undefined>({}, "a") && innerNull<string>({}, "a")
const indexed = <T extends { readonly x: string | null }>(b: { readonly g?: T["x"] }, _w: T): boolean => b.g === undefined
type Cond<T> = T extends string ? null : T
const conditional = <T>(b: { readonly g?: Cond<T> }, _w: T): boolean => b.g === undefined
export const onlyDeferred = (): boolean => indexed<{ readonly x: string | null }>({}, { x: null }) && conditional<number>({}, 1)
/* A key that is there with `undefined` overrides the one before it, which the option of the field cannot tell from a missing key. The declared
 * type `T` does not say that it may be. */
const over = <T>(x: T, d: T): boolean => { const b: Box<T> = { f: x }; const r = { f: d, ...b }; return r.f === undefined }
const overNoInfer = <T>(x: T, d: T): boolean => { const b: Inner<T> = { h: x }; const r = { h: d, ...b }; return r.h === undefined }
type Alias<T> = { readonly f?: T }
export const overText = (x: string): boolean => over<string>(x, "d")
export const onlyOver = (x: string | undefined): boolean => over<string | undefined>(x, "d") || overNoInfer<string | undefined>(x, "d")
export const overBox = (x: string | undefined): string => { const b: Box<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const overAlias = (x: string | undefined): string => { const b: Alias<string | undefined> = { f: x }; const r = { f: "d", ...b }; return r.f ?? "none" }
export const assigned = (x: string | undefined): string => { const b: Box<string | undefined> = { f: x }; const r = Object.assign({ f: "d" }, b); return r.f ?? "none" }
/* A call of itself: `B | undefined` with a `B` that has `undefined` is `B`, so the arguments have an end. */
const again = <A, B>(a: A, b: B, n: number): number => (n <= 0 ? (a === undefined ? 1 : b === null ? 2 : 0) : again<B | undefined, string>(b, "x", n - 1))
const chain = <T>(x: T, n: number): number => (n <= 0 ? (x === undefined ? 1 : 0) : chain<T | undefined>(x, n - 1))
export const againAll = (x: number | undefined, n: number): number => again<string, number | undefined>("a", x, n)
export const chainAll = (x: number, n: number): number => chain<number>(x, n)
