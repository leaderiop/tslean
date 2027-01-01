// T-P6-802
import * as S from "effect/Schema"
const shape = { a: S.String }
;(shape as { a: unknown }).a = undefined
const wide = { ...shape, b: S.Number }
export const x = S.Struct(wide)
export const seven = (): number => 7
