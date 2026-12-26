import { Effect } from "effect"

/** T-P6-258: the value a row of `Effect` hands to its callback, at a parameter the callback declares at another type. */

export interface L {
  readonly v: number | undefined
  readonly n: number
}
export interface V {
  readonly v: number | undefined
}
export type A = { readonly _tag: "A"; readonly v: number }
export type U = A | { readonly _tag: "C"; readonly v: number }
export type Wide = A | { readonly _tag: "C"; readonly v: number } | { readonly _tag: "D"; readonly v: number }
export interface Untagged {
  readonly v: number
}
/** A union of interfaces: TypeScript infers the interface itself for the handler of one of them. */
export interface Missing {
  readonly _tag: "Missing"
  readonly key: number
}
export interface Closed {
  readonly _tag: "Closed"
  readonly key: number
}
export type Fault = Missing | Closed

// Each row.
export const mapped = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: V) => x.v ?? 0)
export const mappedBindings = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: V) => x.v! + 1)
export const flatMapped = (l: L): Effect.Effect<number> => Effect.flatMap(Effect.succeed(l), (x: V) => Effect.succeed(x.v ?? 0))
export const flatMappedBindings = (l: L): Effect.Effect<number> => Effect.flatMap(Effect.succeed(l), (x: V) => Effect.succeed(x.v! + 1))
export const caught = (l: L): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: V) => Effect.succeed(x.v ?? 0))

const failing = (u: U): Effect.Effect<number, U> => Effect.map(Effect.fail(u), () => 1)
const faulty = (f: Fault): Effect.Effect<number, Fault> => Effect.map(Effect.fail(f), () => 1)
export const tagged = (u: U): Effect.Effect<number, U> => Effect.catchTag(failing(u), "A", (x: Untagged) => Effect.succeed(x.v))
export const taggedUnion = (u: U): Effect.Effect<number, U> => Effect.catchTag(failing(u), "A", (x: U) => Effect.succeed(x._tag === "A" ? x.v : 100))
export const taggedInterface = (f: Fault): Effect.Effect<number, Fault> => Effect.catchTag(faulty(f), "Missing", (x) => Effect.succeed(x.key))
export const taggedTag = (f: Fault): Effect.Effect<string, Fault> =>
  Effect.catchTag(Effect.map(faulty(f), () => "none"), "Missing", (x: { readonly _tag: string }) => Effect.succeed(x._tag))

// Each under `yield*`.
export const mapYield = (l: L): Effect.Effect<number> =>
  Effect.gen(function* () {
    const a = yield* Effect.map(Effect.succeed(l), (x: V) => x.v ?? 0)
    return a + 1
  })
export const flatMapYield = (l: L): Effect.Effect<number> =>
  Effect.gen(function* () {
    const a = yield* Effect.flatMap(Effect.succeed(l), (x: V) => Effect.succeed(x.v ?? 0))
    return a + 1
  })
export const catchYield = (l: L): Effect.Effect<number> =>
  Effect.gen(function* () {
    const a = yield* Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: V) => Effect.succeed(x.v ?? 0))
    return a + 1
  })
export const taggedYield = (u: U): Effect.Effect<number, U> =>
  Effect.gen(function* () {
    const run: Effect.Effect<number, U> = Effect.catchTag(failing(u), "A", (x: Untagged) => Effect.succeed(x.v))
    const a = yield* run
    return a + 1
  })

// Each kind of conversion.
export const optional = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number | undefined) => x ?? 50)
export const absent = (n: undefined): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number | undefined) => x ?? 50)
export const optionalParameter = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x?: number) => x ?? 50)
export const nullable = (n: number | null): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number | null | undefined) => (x === null ? 60 : (x ?? 50)))
export const variant = (a: A): Effect.Effect<number> => Effect.map(Effect.succeed(a), (u: U) => (u._tag === "A" ? u.v : 100))
export const widerUnion = (a: U): Effect.Effect<number> => Effect.map(Effect.succeed(a), (u: Wide) => (u._tag === "C" ? u.v : 100))
export const eitherKind = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number | string) => (typeof x === "number" ? x : 100))
export const list = (ls: readonly L[]): Effect.Effect<number> => Effect.map(Effect.succeed(ls), (xs: readonly V[]) => xs[1]?.v ?? 50)
export const pair = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed([l, 1] as const), (x: readonly [V, number]) => x[0].v ?? x[1])
export const entries = (n: number): Effect.Effect<number> =>
  Effect.map(Effect.succeed(new Map([["a", n]])), (x: ReadonlyMap<string, number | undefined>) => x.get("a") ?? 50)
export const computation = (l: L): Effect.Effect<number> =>
  Effect.flatMap(Effect.succeed(Effect.succeed(l)), (e: Effect.Effect<V>) => Effect.map(e, (x) => x.v ?? 50))
/** A function of fewer parameters than the type it is read at. */
export const narrower = (k: number): Effect.Effect<(a: number, b: number) => number> =>
  Effect.map(Effect.succeed((a: number) => a + k), (f: (a: number, b: number) => number) => f)
/** The computation never succeeds, and never fails. */
export const neverFails = (n: number): Effect.Effect<number> => Effect.catch(Effect.succeed(n), (x: V) => Effect.succeed(x.v ?? 0))

// A rest parameter is the list of the one value.
export const rest = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (...xs: readonly number[]) => (xs[0] ?? 50) + xs.length)
export const restConverted = (l: L): Effect.Effect<number> =>
  Effect.flatMap(Effect.succeed(l), (...xs: readonly V[]) => Effect.succeed((xs[0]?.v ?? 50) + xs.length))
type Values = readonly V[]
export const restAlias = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (...xs: Values) => xs.length)

// The names of the program are kept: `p` is what the emission would call the value it is handed.
export const shadowed = (p: number, l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: V) => (x.v ?? 0) + p)
export const nested = (l: L): Effect.Effect<number> =>
  Effect.flatMap(Effect.succeed(l), (x: V) => Effect.map(Effect.succeed(x), (y: { readonly v: number | undefined } | undefined) => (y?.v ?? 1) + (x.v ?? 1)))
