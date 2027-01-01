// T-P6-802
import { Schema } from "effect"
const list = [Schema.String, Schema.Number]
list.length = 3
export const x = Schema.Union(list)
export const seven = (): number => 7
