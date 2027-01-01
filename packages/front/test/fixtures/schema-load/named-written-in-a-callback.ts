// T-P6-802
import { Schema } from "effect"
const names = ["a", "b"]
export const all = names.every((_, i, all) => { all[i] = "a"; return true })
export const x = Schema.Literals(names)
export const y = Schema.Record(x, Schema.String)
export const seven = (): number => 7
