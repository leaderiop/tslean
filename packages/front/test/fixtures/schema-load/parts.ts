// T-P6-802: lists that another file exports. The first can be written by whoever imports it, and the test of that file does not show who does.
import * as S from "effect/Schema"

export const open: S.Top[] = [S.String, S.optionalKey(S.Number)]
export const closed = [S.String, S.optionalKey(S.Number)] as const
