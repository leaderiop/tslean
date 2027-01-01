// T-P6-802
import { Schema } from "effect"
import { base } from "./named-tagged-cycle-called.ts"
export const other = Schema.TaggedStruct("B", { a: Schema.suspend((): typeof base => base) })
