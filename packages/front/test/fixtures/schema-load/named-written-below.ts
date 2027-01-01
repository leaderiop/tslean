// T-P6-802
import { Schema } from "effect"
const parts: { inner: { a: Schema.Top } } = { inner: { a: Schema.String } }
parts.inner.a = Schema.suspend(() => Schema.String)
export const x = (parts.inner.a as Schema.String).check(Schema.isMinLength(1))
export const seven = (): number => 7
