// T-P6-802
import { Schema, Struct } from "effect"
const shape = { a: Schema.String }
const other: { a: unknown } = shape
other.a = undefined
export const x = Schema.Struct(shape)
export const seven = (): number => 7
