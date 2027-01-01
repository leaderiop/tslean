// T-P6-802
import { Struct } from "effect"
import * as S from "effect/Schema"
const table = { fields: { a: S.String }, clear: function (this: { fields: { a: unknown } }): void { this.fields.a = undefined } }
table.clear()
export const x = S.Struct(table.fields)
export const seven = (): number => 7
