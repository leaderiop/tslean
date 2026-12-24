/** T-P5-13 (EL-COMP-007 §9 R-External, EL-COMP-011 §10): a value handed to an Effect row. A row captures its
 * operands in the Effect value it returns, and the model holds that value too, so the hand-off is accepted
 * (`kept*`); a write after it is refused by the program's own write rules (`refusedWrite*`), and an Effect whose
 * success or error channel can hold a writable slot is a writable operand for code outside the model
 * (`refusedHand*`). */
import { Effect } from "effect"

export type Box = { v: number }
export type Err = { readonly _tag: "Err"; code: number }

// 1. The hand-off itself: accepted, whatever reaches the operand.
export const keptFailParam = (e: Err): Effect.Effect<number, Err> => Effect.fail(e)
export const keptSucceedParam = (b: Box): Effect.Effect<Box> => Effect.succeed(b)
export const keptFailLocal = (): Effect.Effect<number, Err> => {
  const e: Err = { _tag: "Err", code: 1 }
  return Effect.fail(e)
}
export const keptFailCallResult = (mk: () => Err): Effect.Effect<number, Err> => Effect.fail(mk())
export const keptFailLiteral = (): Effect.Effect<number, Err> => Effect.fail({ _tag: "Err", code: 1 })
export const keptGenFail = (n: number, onNegative: Err): Effect.Effect<number, Err> =>
  Effect.gen(function* () {
    if (n < 0) {
      return yield* Effect.fail(onNegative)
    }
    return n + 1
  })
export const keptRefail = (ea: Effect.Effect<number, Err>): Effect.Effect<number, Err> => Effect.catch(ea, (e) => Effect.fail(e))
export const keptMkFail = (e: Err): Effect.Effect<number, Err> => Effect.fail(e)

// 2. A write between building the effect and running it: refused by the write rules (spec 007 §3, §4a).
export const refusedWriteAfterFail = (): Effect.Effect<number, Err> => {
  const e: Err = { _tag: "Err", code: 1 }
  const eff = Effect.fail(e)
  e.code = 2
  return eff
}
export const refusedWriteAfterCall = (): Effect.Effect<number, Err> => {
  const e: Err = { _tag: "Err", code: 1 }
  const eff = keptMkFail(e)
  e.code = 2
  return eff
}
export const refusedPushAfterSucceed = (): Effect.Effect<number[]> => {
  const xs: number[] = []
  const eff = Effect.succeed(xs)
  xs.push(1)
  return eff
}

// 3. An Effect handed to code whose body is not in the program: judged by its success and error channels.
// Private and never called: nothing is known of `run` (D-30).
const refusedHandFailure = (e: Err, run: (eff: Effect.Effect<number, Err>) => number): number => run(Effect.fail(e))
const refusedHandSuccess = (b: Box, run: (eff: Effect.Effect<Box>) => number): number => run(Effect.sync(() => b))
export const keptHandNumber = (run: (eff: Effect.Effect<number>) => number): number => run(Effect.succeed(1))
