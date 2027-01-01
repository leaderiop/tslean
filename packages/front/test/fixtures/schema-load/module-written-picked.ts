// T-P6-802
import { Struct } from "effect"
import * as S from "effect/Schema"
const made = S.Struct({ a: S.String })
const picked = Struct.pick(made.fields, ["a"])
;(picked as { a: unknown }).a = undefined
export const x = S.Struct(picked)
export const seven = (): number => 7
