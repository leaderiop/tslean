// T-P6-802
import { Schema } from "effect"
const parts = { a: Schema.String }
delete (parts as { a?: unknown }).a
export const x = parts.a.check(Schema.isMinLength(1))
export const seven = (): number => 7
