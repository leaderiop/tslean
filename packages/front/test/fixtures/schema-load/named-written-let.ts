// T-P6-802
import { Schema } from "effect"
let shape = { a: Schema.String }
shape = { a: undefined as never }
export const x = Schema.Struct(shape)
export const seven = (): number => 7
