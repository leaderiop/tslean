// T-P6-802
import { Schema } from "effect"
interface Fields { readonly a: typeof Schema.String }
const fields: Fields = { get a(): typeof Schema.String { throw new Error("getter") } }
export const x = Schema.Struct({ ...fields })
export const seven = (): number => 7
