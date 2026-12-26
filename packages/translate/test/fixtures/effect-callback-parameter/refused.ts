import { Effect } from "effect"

/** T-P6-258: the parameters of a row's callback that have no conversion from the value the row hands over. Each function is refused
 * alone: `converted` is emitted, and Lean accepts the module. */

export interface L {
  readonly v: number | undefined
  readonly n: number
}
export interface V {
  readonly v: number | undefined
}
export interface N {
  readonly n: number
}
export interface O {
  readonly n: number
  readonly z?: number
}

/** The value may have a `z` that is no number: nothing looks for it at the argument of a row. */
export const gains = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: O) => x.z ?? 7)
export const gainsInList = (ls: readonly N[]): Effect.Effect<number> => Effect.flatMap(Effect.succeed(ls), (xs: readonly O[]) => Effect.succeed(xs.length))
export const gainsInRest = (l: N): Effect.Effect<number> => Effect.map(Effect.succeed(l), (...xs: readonly O[]) => xs.length)
export const gainsCaught = (l: N): Effect.Effect<number> => Effect.catch(Effect.map(Effect.fail(l), () => 1), (x: O) => Effect.succeed(x.z ?? 7))
/** A tuple is no list in Lean. */
export const tupleAsList = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed([n, 1] as const), (xs: readonly number[]) => xs.length)

/** A default and a pattern are read in a block body, which no row has an emission for. */
export const defaulted = (n: number | undefined): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x: number = 5) => x + 1)
export const destructured = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), ({ v }: V) => v ?? 0)

/** The value keeps the keys its parameter does not name: the front end refuses what reads them. */
export const keys = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: V) => Object.keys(x).length)
/** A converted value is another Lean value, so its identity is not observed. */
export const same = (ls: readonly L[]): Effect.Effect<boolean> => Effect.map(Effect.succeed(ls), (x: readonly V[]) => x === ls)
/** Nor is it a second name of a list that is written. */
export const written = (): Effect.Effect<number> =>
  Effect.gen(function* () {
    const ls: number[] = [1]
    const xs = yield* Effect.map(Effect.succeed(ls), (x: (number | undefined)[]) => x)
    xs.push(undefined)
    return ls.length
  })

export const converted = (l: L): Effect.Effect<number> => Effect.map(Effect.succeed(l), (x: V) => x.v ?? 0)
