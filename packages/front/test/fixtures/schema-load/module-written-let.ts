// T-P6-802
import * as S from "effect/Schema"
let shape = { a: S.String }
shape = { a: undefined as never }
export const x = S.Struct(shape)
export const seven = (): number => 7
