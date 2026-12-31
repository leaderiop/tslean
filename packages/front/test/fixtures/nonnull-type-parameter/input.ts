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
