import { Effect } from "effect"

/** T-P6-342: a value that may have a key its type does not name is refused where a conversion would say that the key is absent. Called with
 * `{ n: 1, z: 99 }`, each of these gives 99 in Node. */

interface N {
  readonly n: number
}
interface O {
  readonly n: number
  readonly z?: number
}
interface In {
  readonly in: N
}
interface InO {
  readonly in: O
}

const given = (l: N): Effect.Effect<N> => Effect.succeed(l)
const orSeven = (x: O): number => x.z ?? 7

export const succeeds = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed<O>(l), orSeven)
export const fails = (l: N): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail<O>(l), () => 1), (x) => Effect.succeed(x.z ?? 7))
interface Z {
  readonly n: number
  readonly z: number
}
/** The object is exact as a `Z`, and the channel is of `N`, which does not say that it has a `z`. */
export const gainsPastType = (l: N): Effect.Effect<number> =>
  Effect.map(Effect.flatMap<number, never, never, N, never, never>(Effect.succeed(l.n), () => Effect.succeed<Z>({ n: 1, z: 99 })), (x: O) => x.z ?? 7)
export const gains = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: O) => x.z ?? 7)
export const gainsByName = (l: N): Effect.Effect<number> => {
  const e = Effect.succeed(l)
  return Effect.map(e, (x: O) => x.z ?? 7)
}
export const gainsByCall = (l: N): Effect.Effect<number> => Effect.map(given(l), (x: O) => x.z ?? 7)
export const gainsGiven = (l: N): Effect.Effect<number> => Effect.map(given(l), orSeven)
export const gainsFlat = (l: N): Effect.Effect<number> => Effect.flatMap(Effect.succeed(l), (x: O) => Effect.succeed(x.z ?? 7))
export const gainsCaught = (l: N): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: O) => Effect.succeed(x.z ?? 7))
export const gainsRest = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed(l), (...xs: readonly O[]) => xs[0]?.z ?? 7)
export const gainsInList = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed([l]), (xs: readonly O[]) => xs[0]?.z ?? 7)
export const gainsInside = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed({ in: l }), (x: InO) => x.in.z ?? 7)
export const gainsSync = (l: N): Effect.Effect<number> => Effect.map(Effect.sync(() => l), (x: O) => x.z ?? 7)
export const gainsChosen = (l: N): Effect.Effect<number> => Effect.map(l.n > 0 ? Effect.succeed(l) : Effect.succeed({ n: 2 }), (x: O) => x.z ?? 7)
export const gainsGen = (l: N): Effect.Effect<number> =>
  Effect.map(
    Effect.gen(function* () {
      const x = yield* given(l)
      return x
    }),
    (x: O) => x.z ?? 7,
  )
export const gainsChain = (l: N): Effect.Effect<number> => Effect.map(Effect.flatMap(Effect.succeed(1), () => given(l)), (x: O) => x.z ?? 7)
export const gainsPast = (l: N): Effect.Effect<number> => Effect.map(Effect.map(Effect.succeed(l), (x) => x), (x: O) => x.z ?? 7)
/** What the computation before it gives reaches the row too, past a `catch`. */
export const gainsThroughCatch = (l: N): Effect.Effect<number> =>
  Effect.map(Effect.catch(Effect.succeed(l), () => Effect.succeed<N>({ n: 1 })), (x: O) => x.z ?? 7)
export const gainsByHandler = (l: N): Effect.Effect<number> =>
  Effect.map(Effect.catch(Effect.map(Effect.fail(1), (): N => ({ n: 1 })), () => Effect.succeed(l)), (x: O) => x.z ?? 7)
export const gainsFailureOfMap = (l: N): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: O) => Effect.succeed(x.z ?? 7))
export const gainsFailureOfFlat = (l: N): Effect.Effect<number> =>
  Effect.catch(Effect.flatMap(Effect.map(Effect.fail(l), () => 1), () => Effect.map(Effect.fail<N>({ n: 5 }), () => 1)), (x: O) => Effect.succeed(x.z ?? 7))
export const gives = (l: N): Effect.Effect<number> => Effect.map(Effect.map<number, never, never, O>(Effect.succeed(1), (): N => l), orSeven)
export const syncs = (l: N): Effect.Effect<number> => Effect.map(Effect.sync<O>((): N => l), orSeven)

type A = { readonly _tag: "A"; readonly n: number }
type U = A | { readonly _tag: "C"; readonly n: number }
type AZ = { readonly _tag: "A"; readonly n: number; readonly z?: number }
type UZ = AZ | { readonly _tag: "C"; readonly n: number }
/** Called with `{ _tag: "A", n: 1, z: 99 }`. */
export const tagged = (a: A): Effect.Effect<number, U> => Effect.catchTag(Effect.map(Effect.fail<U>(a), () => 1), "A", (x: AZ) => Effect.succeed(x.z ?? 7))
export const failureBeforeTag = (a: A): Effect.Effect<number> => {
  const e: Effect.Effect<number, U> = Effect.catchTag(Effect.map(Effect.fail<U>(a), () => 1), "C", () => Effect.map(Effect.fail<U>({ _tag: "C", n: 1 }), () => 1))
  return Effect.catch(e, (x: UZ) => Effect.succeed(x._tag === "A" ? (x.z ?? 7) : 8))
}
export const failureOfHandler = (a: A): Effect.Effect<number> => {
  const e: Effect.Effect<number, U> = Effect.catchTag(Effect.map(Effect.fail<U>({ _tag: "C", n: 1 }), () => 1), "C", () => Effect.map(Effect.fail<U>(a), () => 1))
  return Effect.catch(e, (x: UZ) => Effect.succeed(x._tag === "A" ? (x.z ?? 7) : 8))
}
export const successOfHandler = (l: N): Effect.Effect<number, U> => {
  const e: Effect.Effect<N, U> = Effect.catchTag(Effect.flatMap(Effect.map(Effect.fail<U>({ _tag: "C", n: 1 }), () => 1), () => Effect.succeed<N>({ n: 1 })), "C", () => Effect.succeed(l))
  return Effect.map(e, (x: O) => x.z ?? 7)
}
const none = (n: number): Effect.Effect<number, U> => (n > 0 ? Effect.succeed(n) : Effect.map(Effect.fail<U>({ _tag: "C", n: 1 }), () => 1))
export const successBeforeTag = (l: N): Effect.Effect<number, U> => {
  const e: Effect.Effect<N, U> = Effect.catchTag(Effect.flatMap(none(1), () => Effect.succeed(l)), "C", () => Effect.succeed<N>({ n: 1 }))
  return Effect.map(e, (x: O) => x.z ?? 7)
}
export const failureOfCatch = (l: N): Effect.Effect<number> =>
  Effect.catch(Effect.catch(Effect.map(Effect.fail(1), () => 1), () => Effect.fail(l)), (x: O) => Effect.succeed(x.z ?? 7))
export const failureByFlat = (l: N): Effect.Effect<number> =>
  Effect.catch(Effect.flatMap(Effect.map(Effect.succeed(1), (x) => x), () => Effect.map(Effect.fail(l), () => 1)), (x: O) => Effect.succeed(x.z ?? 7))
