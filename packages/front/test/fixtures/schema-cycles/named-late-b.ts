import { Schema } from "effect"
import { lateA } from "./named-late-a.ts"
export const lateB = Schema.Struct({ a: Schema.suspend((): typeof lateA => lateA) })
