import { Schema } from "effect"
import { pipedA } from "./named-piped-a.ts"
export const pipedB = Schema.Struct({ a: Schema.suspend((): typeof pipedA => pipedA) })
