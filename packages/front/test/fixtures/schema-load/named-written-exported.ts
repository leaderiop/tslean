// T-P6-802
import { Schema } from "effect"
export const shape = { a: Schema.String }
;(shape as { a: unknown })["a"] = undefined
export const x = Schema.Struct(shape)
export const seven = (): number => 7
