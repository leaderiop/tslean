// T-P2-128: Effect.gen block forms of lower/gen.ts that no other front test reaches.
import { Effect } from "effect"

export const plainFunction = (): Effect.Effect<number> =>
  // @ts-expect-error Effect.gen takes a generator function
  Effect.gen(function () {
    return 1
  })
export const withParameter = (): Effect.Effect<number> =>
  // @ts-expect-error the generator takes no parameters
  Effect.gen(function* (n: number) {
    return n
  })
export const assignsOuter = (): Effect.Effect<number> => {
  let n = 0
  const e = Effect.gen(function* () {
    n = 1
    return 0
  })
  return e
}
export const loopInGen = (xs: readonly number[]): Effect.Effect<number> =>
  Effect.gen(function* () {
    let total = 0
    for (const x of xs) {
      total = total + x
    }
    return total
  })
export const fieldInGen = (): Effect.Effect<number> => {
  const o = { n: 0 }
  return Effect.gen(function* () {
    o.n = 2
    return 0
  })
}
