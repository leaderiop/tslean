// T-P6-846: the other values of the library `effect` that a caller can hand in. Of an `Option` and a `Result` only fields are read.
import { Cause, Chunk, Effect, Exit, Option, Result } from "effect"
type O = Option.Option<number>
type R = Result.Result<number, string>
export const isSome = (o: O): boolean => o._tag === "Some"
export const valueOr = (o: O): number => (o._tag === "Some" ? o.value : 0)
export const isSuccess = (r: R): boolean => r._tag === "Success"
export const successOr = (r: R): number => (r._tag === "Success" ? r.success : 0)
export const sameTag = (o: O): boolean => o._tag === o._tag

export const isSomeOf = (o: O): boolean => Option.isSome(o)
export const mapOf = (o: O): O => Option.map(o, (n) => n)
export const pipeOf = (o: O): number => o.pipe(Option.getOrElse(() => 0))
export const pipeOfResult = (r: R): number => r.pipe(Result.getOrElse(() => 0))
export const pipeOfEffect = (e: Effect.Effect<number>): Effect.Effect<number> => e.pipe(Effect.map((n) => n))
export const tagOfExit = (x: Exit.Exit<number, string>): boolean => x._tag === "Success"
export const yieldOfExit = (x: Exit.Exit<number, string>): Effect.Effect<number, string> => Effect.gen(function* () { return yield* x })
export const reasons = (c: Cause.Cause<string>): number => c.reasons.length
export const sizeOf = (c: Chunk.Chunk<number>): number => c.length
export const loopOf = (c: Chunk.Chunk<number>): number => { for (const n of c) return n; return 0 }
