// T-P6-802
import { Schema } from "effect"
const list = [Schema.String, Schema.Number]
list[Symbol.iterator] = (): never => { throw new Error("iterator") }
export const x = Schema.Union([...list])
export const seven = (): number => 7
