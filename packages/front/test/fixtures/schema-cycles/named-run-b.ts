import { Schema } from "effect"
import { runA } from "./named-run-a.ts"
export const runB = Schema.Struct({ a: Schema.suspend((): typeof runA => runA) })
