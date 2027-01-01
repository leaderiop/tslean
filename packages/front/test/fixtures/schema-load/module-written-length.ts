// T-P6-802
import * as S from "effect/Schema"
const list = [S.String, S.Number]
list.length = 3
export const x = S.Union(list)
export const seven = (): number => 7
