import { Context, Effect } from "effect"

export interface Shape {
  readonly n: number
}
export const TagOne = Context.Service<Shape>("app/Same")
export const TagTwo = Context.Service<Shape>("app/Same")

export const useOne = (): Effect.Effect<number, never, Shape> =>
  Effect.gen(function* () {
    const a = yield* TagOne
    return a.n
  })
export const useTwo = (): Effect.Effect<number, never, Shape> =>
  Effect.gen(function* () {
    const a = yield* TagTwo
    return a.n
  })
