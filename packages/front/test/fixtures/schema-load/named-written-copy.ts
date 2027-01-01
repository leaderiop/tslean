// T-P6-802
import { Schema } from "effect"
const parts = { inner: { a: Schema.String } }
const copy = { ...parts }
;(copy.inner as { a: unknown }).a = undefined
export const x = Schema.Struct(parts.inner)
export const seven = (): number => 7
