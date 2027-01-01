// T-P6-802
import { Schema } from "effect"
const names = ["a", "b"]
names.pop()
export const x = Schema.Literals(names)
export const y = Schema.Record(x, Schema.String)
export const seven = (): number => 7
