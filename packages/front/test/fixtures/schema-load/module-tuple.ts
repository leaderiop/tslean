// T-P6-802
import * as S from "effect/Schema"
export const x = S.Tuple([S.optionalKey(S.String), S.Number])
export const seven = (): number => 7
