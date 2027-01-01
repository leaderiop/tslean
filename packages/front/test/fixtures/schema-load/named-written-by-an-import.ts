// T-P6-802
import { Schema } from "effect"
import { open } from "./parts.ts"
open.push(Schema.Null)
export const x = Schema.Tuple(open)
export const seven = (): number => 7
