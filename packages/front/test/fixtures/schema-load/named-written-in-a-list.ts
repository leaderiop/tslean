// T-P6-802
import { Schema } from "effect"
const shape = { a: Schema.String }
for (const each of [shape] as { a: unknown }[]) each.a = undefined
export const x = Schema.Struct(shape)
export const seven = (): number => 7
