// T-P6-802
import * as S from "effect/Schema"
const parts = { a: S.String }
delete (parts as { a?: unknown }).a
export const x = parts.a.check(S.isMinLength(1))
export const seven = (): number => 7
