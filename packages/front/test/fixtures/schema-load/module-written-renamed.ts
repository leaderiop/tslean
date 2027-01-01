// T-P6-802
import { Struct } from "effect"
import * as S from "effect/Schema"
const made = S.Struct({ a: S.String })
const shape = Struct.renameKeys(made.fields, { a: "b" })
;(shape as { b: unknown }).b = undefined
export const x = S.Struct(shape)
export const seven = (): number => 7
