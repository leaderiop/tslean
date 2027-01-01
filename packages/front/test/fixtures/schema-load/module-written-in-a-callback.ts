// T-P6-802
import * as S from "effect/Schema"
const names = ["a", "b"]
export const all = names.every((_, i, all) => { all[i] = "a"; return true })
export const x = S.Literals(names)
export const y = S.Record(x, S.String)
export const seven = (): number => 7
