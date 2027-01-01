// T-P6-802
import { pipe } from "effect"
import * as S from "effect/Schema"
const parts: S.Top[] = [S.String]
pipe(parts, (to) => { to.unshift(S.optionalKey(S.Number)) })
export const x = S.Tuple(parts)
export const seven = (): number => 7
