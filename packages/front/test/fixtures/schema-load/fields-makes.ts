// T-P6-809: the fields of a schema without some of them, as qadi writes it (`AllowEntry`).
import { Struct } from "effect"
import * as S from "effect/Schema"
const Wire = S.TaggedStruct("Allow", { subjectId: S.String, trace: S.Number, at: S.optional(S.Number) })
const Shown = S.Union([S.Literal("a"), S.String])
const without = (fields: typeof Wire.fields) => Struct.omit(fields, ["trace"])
const entry = Wire.mapFields((fields) => ({ ...Struct.omit(fields, ["trace"]), shown: Shown }))
const keys = ["subjectId", "trace"] as const
const own = { a: S.String, b: S.Number }
export const omitted = Wire.mapFields((fields) => ({ ...Struct.omit(fields, ["subjectId", "trace"]), shown: Shown }))
export const omittedAlone = Wire.mapFields((fields) => Struct.omit(fields, ["subjectId"]))
export const omittedByName = Wire.mapFields(without)
export const omittedInABlock = Wire.mapFields((fields) => { return Struct.omit(fields, ["at"]) })
export const picked = Wire.mapFields((fields) => ({ ...Struct.pick(fields, ["at"]), shown: Shown }))
export const pickedTwice = Wire.mapFields((fields) => { const rest = Struct.omit(fields, ["at"]); return Struct.pick(rest, ["trace"]) })
export const ofAnObject = S.Struct({ ...Struct.omit(own, ["b"]), shown: Shown })
export const inAnother = S.Struct({ entry: S.Union([entry, Shown]) })
export const byAConstant = Wire.mapFields((fields) => Struct.omit(fields, keys))
