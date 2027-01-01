// T-P6-802
import { Schema } from "effect"
const parts: Record<string, Schema.Top> = { a: Schema.String }
parts["a"] = Schema.suspend(() => Schema.String)
export const x = (parts["a"] as Schema.String).check(Schema.isMinLength(1))
export const seven = (): number => 7
