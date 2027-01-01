// T-P6-802
import { Struct } from "effect"
import * as S from "effect/Schema"
const shape = { ["a"]: S.String }
;(shape as { a: unknown }).a = undefined
export const x = S.Struct(shape)
export const seven = (): number => 7
