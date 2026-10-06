import { Context, Effect } from "effect"

export interface ShapeA {
  readonly n: number
}
export interface ShapeB {
  readonly s: string
}
export const TagA = Context.Service<ShapeA>("app/Same")
export const TagB = Context.Service<ShapeB>("app/Same")

// One requirement set holding two ports with ONE key and different shapes: no slot can serve both.
export const both = (): Effect.Effect<number, never, ShapeA | ShapeB> =>
  Effect.gen(function* () {
    const a = yield* TagA
    const b = yield* TagB
    return a.n + b.s.length
  })
