// T-P6-802
import * as S from "effect/Schema"
const names = ["a", "b"]
names.pop()
export const x = S.Literals(names)
export const y = S.Record(x, S.String)
export const seven = (): number => 7
