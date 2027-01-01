// T-P6-802
import { Schema } from "effect"
const shape = { a: Schema.String }
;(shape as { a: unknown }).a = undefined
const wide = { ...shape, b: Schema.Number }
export const x = Schema.Struct(wide)
export const seven = (): number => 7
