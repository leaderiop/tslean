// T-P6-802
import * as S from "effect/Schema"
const list = [S.String, S.Number]
list[Symbol.iterator] = (): never => { throw new Error("iterator") }
export const x = S.Union([...list])
export const seven = (): number => 7
