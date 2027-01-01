// T-P6-802: schema constants of files that import each other. One read is kept and the other is not.
import { Schema } from "effect"
import { bothB } from "./named-both-b.ts"
export const bothA = Schema.String
export const both = Schema.Struct({ a: Schema.suspend(() => bothB), b: Schema.NullOr(bothB) })
