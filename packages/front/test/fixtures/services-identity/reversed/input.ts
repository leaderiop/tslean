import { Context, Effect } from "effect"

export interface ShapeA {
  readonly n: number
}
export interface ShapeB {
  readonly s: string
}
export const TagB = Context.Service<ShapeB>("app/Same")
export const TagA = Context.Service<ShapeA>("app/Same")

export const useB = (): Effect.Effect<string, never, ShapeB> =>
  Effect.gen(function* () {
    const b = yield* TagB
    return b.s
  })
export const useA = (): Effect.Effect<number, never, ShapeA> =>
  Effect.gen(function* () {
    const a = yield* TagA
    return a.n
  })
