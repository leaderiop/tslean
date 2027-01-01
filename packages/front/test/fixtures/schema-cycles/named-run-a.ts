// T-P6-802: schema constants of files that import each other. `mapFields` runs its function at once: Node fails where `run-b` is the first.
import { Schema } from "effect"
import { runB } from "./named-run-b.ts"
export const runA = Schema.String
export const mapped = Schema.Struct({ a: Schema.String }).mapFields((f) => ({ ...f, b: runB }))
