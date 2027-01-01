// T-P6-802
import { Schema } from "effect"
const shape = { a: Schema.String }
Object.defineProperty(shape, "a", { enumerable: true, get: (): never => { throw new Error("getter") } })
export const x = Schema.Struct(shape)
export const seven = (): number => 7
