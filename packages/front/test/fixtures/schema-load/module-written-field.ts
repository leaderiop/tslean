// T-P6-802
import * as S from "effect/Schema"
const parts: Record<string, S.Top> = { a: S.String }
parts["a"] = S.suspend(() => S.String)
export const x = (parts["a"] as S.String).check(S.isMinLength(1))
export const seven = (): number => 7
