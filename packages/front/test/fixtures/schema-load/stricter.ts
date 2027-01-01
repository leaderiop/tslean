// T-P6-802: effect 4.0.0-rc.117 makes each of these, and 4.1.2 throws: an index signature takes no value that is optional, or is encoded to one that is.
import * as S from "effect/Schema"
import * as Getter from "effect/SchemaGetter"
import { Effect } from "effect"

const both = { decode: Getter.passthrough(), encode: Getter.passthrough() } as never
const maybe = S.String.pipe(S.encodeTo(S.optionalKey(S.String), both))

export const recordOptional = S.Record(S.String, S.optional(S.String))
export const recordOfEither = S.Record(S.Union([S.Literal("a"), S.String]), S.optional(S.String))
export const recordEncoded = S.Record(S.String, maybe)
export const recordOption = S.Record(S.String, S.OptionFromOptional(S.Number))
export const recordDefault = S.Record(S.String, S.UndefinedOr(S.Number).pipe(S.withDecodingDefault(Effect.succeed(1) as never)))
export const recordDefaultKey = S.Record(S.String, S.String.pipe(S.withDecodingDefaultKey(Effect.succeed("a") as never)))
export const recordMutable = S.Record(S.String, S.mutableKey(S.optional(S.String)))
export const withRest = S.StructWithRest(S.Struct({ a: S.String }), [S.Record(S.String, S.optional(S.String))])
export const withRestDefault = S.StructWithRest(S.Struct({ a: S.String }), [S.Record(S.String, S.String.pipe(S.withDecodingDefaultKey(Effect.succeed("a") as never)))])
export const recordOfAUnion = S.Record(S.Union([S.String]), S.optional(S.String))
export const defaultIsNull = S.Struct({ a: S.String.pipe(S.withDecodingDefault(null as never)) })
export const typeDefaultIsNull = S.Struct({ a: S.String.pipe(S.withDecodingDefaultType(null as never)) })
