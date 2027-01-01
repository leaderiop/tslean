// T-P6-802
import { Schema, Struct } from "effect"
const shape = { ["a"]: Schema.String }
;(shape as { a: unknown }).a = undefined
export const x = Schema.Struct(shape)
export const seven = (): number => 7
