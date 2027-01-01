// T-P6-802
import * as S from "effect/Schema"
const shape = { a: S.String }
for (const each of [shape] as { a: unknown }[]) each.a = undefined
export const x = S.Struct(shape)
export const seven = (): number => 7
