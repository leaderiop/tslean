// T-P6-802
import * as S from "effect/Schema"
const parts: S.Top[] = [S.String]
const write = (to: S.Top[]): void => { to.unshift(S.optionalKey(S.Number)) }
write(parts)
export const x = S.Tuple(parts)
export const seven = (): number => 7
