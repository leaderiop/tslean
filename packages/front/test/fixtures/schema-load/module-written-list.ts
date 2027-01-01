// T-P6-802
import * as S from "effect/Schema"
const parts: S.Top[] = [S.String]
parts.unshift(S.optionalKey(S.Number))
export const x = S.Tuple(parts)
export const seven = (): number => 7
