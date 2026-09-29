/** Every non-admitted Effect form refuses with a located adapter diagnostic
 * (EL-COMP-011 §9, T-P5-02). */
import { Context, Data, Effect, Exit, Layer, pipe } from "effect"
import { ClockTag, Store, type Clock, type StoreShape } from "./services.ts"
import type { AppError, NotFound } from "./data.ts"

// TSL-E401 — outside the admitted surface.
export const dataLast = Effect.map((n: number) => n + 1)
export const dieRow = (): Effect.Effect<never> => Effect.die("boom")
export const pipeMethod = (ea: Effect.Effect<number>): Effect.Effect<number> => ea.pipe(Effect.map((n: number) => n + 1))
export const pipeFunction = (ea: Effect.Effect<number>): Effect.Effect<number> => pipe(ea, Effect.map((n: number) => n + 1))
export const allOptions = (a: Effect.Effect<number>, b: Effect.Effect<number>): Effect.Effect<[number, number]> =>
  Effect.all([a, b], { concurrency: 2 })
export const allRecord = (a: Effect.Effect<number>, b: Effect.Effect<number>): Effect.Effect<{ a: number; b: number }> =>
  Effect.all({ a, b })
export const catchTagArray = (ea: Effect.Effect<number, AppError>): Effect.Effect<number> =>
  Effect.catchTag(ea, ["NotFound", "Invalid"], () => Effect.succeed(0))
export const catchTagFallback = (ea: Effect.Effect<number, AppError>): Effect.Effect<number> =>
  Effect.catchTag(ea, "NotFound", () => Effect.succeed(0), () => Effect.succeed(1))
export const genOptions = (): Effect.Effect<number> => Effect.gen({ self: 1 }, function* () {
  return 1
})
export const effectVoid = (): Effect.Effect<void> => Effect.void
export const yieldError = (e: NotFound): Effect.Effect<number, NotFound> =>
  Effect.gen(function* () {
    return yield* e
  })
export class WithMembers extends Data.TaggedClass("WithMembers")<{ readonly n: number }> {
  get twice(): number {
    return this.n * 2
  }
}
export const readMessage = (e: NotFound): string => e.message
export const exitParam = (x: Exit.Exit<number>): number => (Exit.isSuccess(x) ? 1 : 0)

// TSL-E402 — Layer wiring.
export const layerConst: Layer.Layer<Clock> = Layer.succeed(ClockTag, { now: () => Effect.succeed(1), label: "fixed" })
export const layerFunction = (n: number): Layer.Layer<Clock> => Layer.succeed(ClockTag, { now: () => Effect.succeed(n), label: "n" })
export const layerUntyped = () => Layer.succeed(ClockTag, { now: () => Effect.succeed(2), label: "two" })

// TSL-E403 — ports outside their shape.
export const tagValue = () => ClockTag
export const tagKey = (): string => ClockTag.key
export const tagOf = (shape: StoreShape) => Store.of(shape)
export interface Plain {
  readonly x: number
}
export const notAPort = (): Effect.Effect<number, never, Plain> => Effect.succeed(1)
export class StrayMember extends Context.Service<StrayMember, StoreShape>()("app/Stray") {
  static count = 1
  static readonly layer: Layer.Layer<StrayMember> = Layer.succeed(StrayMember, { get: () => Effect.succeed(1) })
  static readonly get = (key: string) => StrayMember.use((s) => s.get(key))
}
export interface OtherShape {
  readonly y: () => Effect.Effect<number>
}
export const DupA = Context.Service<StoreShape>("app/Dup")
export const DupB = Context.Service<OtherShape>("app/Dup")
export const dupUser = (): Effect.Effect<number, string, StoreShape | OtherShape> =>
  Effect.gen(function* () {
    const a = yield* DupA
    const b = yield* DupB
    const x = yield* a.get("k")
    const y = yield* b.y()
    return x + y
  })
export const serviceAsType = (s: Store): number => (s === s ? 1 : 0)

// TSL-E404 — throw / try inside an Effect.gen body.
export const throwInGen = (flag: boolean): Effect.Effect<number> =>
  Effect.gen(function* () {
    if (flag) throw new Error("boom")
    return 1
  })
export const tryInGen = (): Effect.Effect<number> =>
  Effect.gen(function* () {
    try {
      return 1
    } finally {
      // finalizer
    }
  })

// TSL-E405 — channels that do not embed.
export interface Solo {
  readonly _tag: "Solo"
  readonly n: number
}
export const catchTagNotAUnion = (ea: Effect.Effect<number, Solo>): Effect.Effect<number> =>
  Effect.catchTag(ea, "Solo", () => Effect.succeed(0))
export const catchTagOtherSuccess = (ea: Effect.Effect<"a", AppError>): Effect.Effect<"a" | "b", AppError> =>
  Effect.catchTag(ea, "NotFound", () => Effect.succeed("b" as const))
export const catchTagWiderError = (ea: Effect.Effect<number, AppError>, solo: Solo): Effect.Effect<number, AppError | Solo> =>
  Effect.catchTag(ea, "NotFound", () => Effect.fail(solo))
export const catchOtherSuccess = (ea: Effect.Effect<"a", AppError>): Effect.Effect<"a" | "b"> =>
  Effect.catch(ea, () => Effect.succeed("b" as const))
