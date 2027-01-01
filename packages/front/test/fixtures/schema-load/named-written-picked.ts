// T-P6-802
import { Schema, Struct } from "effect"
const made = Schema.Struct({ a: Schema.String })
const picked = Struct.pick(made.fields, ["a"])
;(picked as { a: unknown }).a = undefined
export const x = Schema.Struct(picked)
export const seven = (): number => 7
