import { Effect } from "effect"

/** T-P6-342: what a row of `Effect` stores or calls lands at a flow site. Each function takes one number. */

export interface N {
  readonly n: number
}
export interface O {
  readonly n: number
  readonly z?: number
}
export interface In {
  readonly in: N
}
export interface InO {
  readonly in: O
}
export type A = { readonly _tag: "A"; readonly v: number }
export type U = A | { readonly _tag: "C"; readonly v: number }
export type AZ = { readonly _tag: "A"; readonly v: number; readonly z?: number }
export type UZ = AZ | { readonly _tag: "C"; readonly v: number }

const made = (n: number): Effect.Effect<N> => Effect.succeed({ n })
const orSeven = (x: O): number => x.z ?? 7
const KN: N = { n: 3 }

// The argument of `succeed` and `fail` lands in the channel of the row.
export const failed = (v: number): Effect.Effect<never, U> => Effect.fail<U>({ _tag: "A", v })
export const failedByName = (v: number): Effect.Effect<never, U> => {
  const a: A = { _tag: "A", v }
  return Effect.fail<U>(a)
}
export const succeeds = (v: number): Effect.Effect<U> => Effect.succeed<U>({ _tag: "C", v })
export const succeedsFilled = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed<O>({ n }), orSeven)
export const succeedsOption = (n: number): Effect.Effect<number | undefined> => Effect.succeed<number | undefined>(n)
export const yielded = (v: number): Effect.Effect<number, U> =>
  Effect.gen(function* () {
    if (v > 2) yield* Effect.fail<U>({ _tag: "C", v })
    return v
  })

// The value a row hands over is known: a literal, a name of one, what a function of the program makes, what another row gives.
export const gains = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed({ n }), (x: O) => x.z ?? 7)
export const gainsByName = (n: number): Effect.Effect<number> => {
  const e = Effect.succeed({ n })
  return Effect.map(e, (x: O) => x.z ?? 7)
}
export const gainsByCall = (n: number): Effect.Effect<number> => Effect.map(made(n), (x: O) => x.z ?? 7)
export const gainsConstant = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(KN), (x: O) => x.z ?? n)
export const gainsGiven = (n: number): Effect.Effect<number> => Effect.map(made(n), orSeven)
export const gainsFlat = (n: number): Effect.Effect<number> => Effect.flatMap(made(n), (x: O) => Effect.succeed(x.z ?? 7))
export const gainsCaught = (n: number): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail({ n }), () => 1), (x: O) => Effect.succeed(x.z ?? 7))
export const gainsTagged = (v: number): Effect.Effect<number, U> => Effect.catchTag(Effect.map(Effect.fail<U>({ _tag: "A", v }), () => 1), "A", (x: AZ) => Effect.succeed(x.z ?? 7))
export const gainsRest = (n: number): Effect.Effect<number> => Effect.map(made(n), (...xs: readonly O[]) => xs[0]?.z ?? xs.length)
export const gainsOption = (n: number): Effect.Effect<number> => Effect.map(made(n), (x: O | undefined) => x?.z ?? 7)
export const gainsInList = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed([{ n }, { n: 2 }]), (xs: readonly O[]) => xs[0]?.z ?? xs.length)
export const gainsInside = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed({ in: { n } }), (x: InO) => x.in.z ?? 7)
export const gainsSync = (n: number): Effect.Effect<number> => Effect.map(Effect.sync(() => ({ n })), (x: O) => x.z ?? 7)
export const gainsChosen = (n: number): Effect.Effect<number> => Effect.map(n > 1 ? made(n) : Effect.succeed({ n: 2 }), (x: O) => x.z ?? x.n)
export const gainsGen = (n: number): Effect.Effect<number> =>
  Effect.map(
    Effect.gen(function* () {
      const x = yield* made(n)
      return { n: x.n + 1 }
    }),
    (x: O) => x.z ?? x.n,
  )
export const gainsChain = (n: number): Effect.Effect<number> =>
  Effect.map(Effect.flatMap(made(n), (a) => Effect.map(made(a.n), (b) => ({ n: b.n + 1 }))), (x: O) => x.z ?? x.n)
export const gainsThroughCatch = (n: number): Effect.Effect<number> =>
  Effect.map(Effect.catch(Effect.flatMap(Effect.fail(n), () => made(1)), (k) => made(k)), (x: O) => x.z ?? x.n)
export const gainsFailureOfMap = (n: number): Effect.Effect<number> =>
  Effect.catch(Effect.flatMap(Effect.map(Effect.fail<N>({ n }), () => 1), () => Effect.map(Effect.fail<N>({ n: 5 }), () => 1)), (x: O) => Effect.succeed(x.z ?? x.n))
export const gainsFailureOfCatch = (n: number): Effect.Effect<number> =>
  Effect.catch(Effect.catch(Effect.map(Effect.fail(n), () => 1), (k) => Effect.fail<N>({ n: k })), (x: O) => Effect.succeed(x.z ?? x.n))
export const gainsFailureOfTag = (v: number): Effect.Effect<number> => {
  const e: Effect.Effect<number, U> = Effect.catchTag(Effect.map(Effect.fail<U>({ _tag: "C", v }), () => 1), "C", (c) => Effect.map(Effect.fail<U>({ _tag: "A", v: c.v }), () => 1))
  return Effect.catch(e, (x: UZ) => Effect.succeed(x._tag === "A" ? (x.z ?? x.v) : 8))
}
export const gainsThroughTag = (v: number): Effect.Effect<number, U> => {
  const e: Effect.Effect<N, U> = Effect.catchTag(Effect.flatMap(Effect.map(Effect.fail<U>({ _tag: "C", v }), () => 1), () => made(1)), "C", (c) => made(c.v))
  return Effect.map(e, (x: O) => x.z ?? x.n)
}

// What the function gives lands in the success of `map` and of `sync`.
export const gives = (n: number): Effect.Effect<number> => Effect.map(Effect.map<number, never, never, O>(Effect.succeed(n), (x): N => ({ n: x })), orSeven)
export const givesVariant = (n: number): Effect.Effect<U> => Effect.map<number, never, never, U>(Effect.succeed(n), (v): A => ({ _tag: "A", v }))
export const syncs = (v: number): Effect.Effect<U> => Effect.sync<U>((): A => ({ _tag: "A", v }))
export const syncsFilled = (n: number): Effect.Effect<number> => Effect.map(Effect.sync<O>((): N => ({ n })), orSeven)
export const syncsOption = (n: number): Effect.Effect<number | undefined> => Effect.sync<number | undefined>((): number => n + 1)
/** A computation that the function gives succeeds with another type than the row. */
export const flatOption = (n: number): Effect.Effect<number | undefined> =>
  Effect.flatMap<number, never, never, number | undefined, never, never>(Effect.succeed(n), (x): Effect.Effect<number | undefined> => Effect.succeed(x))
