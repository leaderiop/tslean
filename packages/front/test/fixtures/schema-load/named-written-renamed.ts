// T-P6-802
import { Schema, Struct } from "effect"
const made = Schema.Struct({ a: Schema.String })
const shape = Struct.renameKeys(made.fields, { a: "b" })
;(shape as { b: unknown }).b = undefined
export const x = Schema.Struct(shape)
export const seven = (): number => 7
