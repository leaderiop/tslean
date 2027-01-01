// T-P6-802
import * as S from "effect/Schema"
const parts = { inner: { a: S.String } }
;(parts.inner as { a: unknown }).a = undefined
export const x = S.Struct(parts.inner)
export const seven = (): number => 7
