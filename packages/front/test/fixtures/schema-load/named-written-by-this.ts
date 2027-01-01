// T-P6-802
import { Schema, Struct } from "effect"
const table = { fields: { a: Schema.String }, clear: function (this: { fields: { a: unknown } }): void { this.fields.a = undefined } }
table.clear()
export const x = Schema.Struct(table.fields)
export const seven = (): number => 7
