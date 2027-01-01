// T-P6-802
import { Schema } from "effect"
const names = ["a", "b"]
const same = names.valueOf() as string[]
same[1] = "a"
export const x = Schema.Literals(names)
export const y = Schema.Record(x, Schema.String)
export const seven = (): number => 7
