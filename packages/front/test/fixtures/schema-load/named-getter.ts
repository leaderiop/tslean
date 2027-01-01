// T-P6-802
import { Schema } from "effect"
interface Has { readonly schema: typeof Schema.String }
const has: Has = { get schema(): typeof Schema.String { throw new Error("getter") } }
export const x = has.schema
export const seven = (): number => 7
