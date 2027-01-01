// T-P6-802
import * as S from "effect/Schema"
export const bad = S.Tuple([S.optionalKey(S.String), S.Number])
export const x = S.Struct({ bad: S.NullOr(bad) })
export const seven = (): number => 7
