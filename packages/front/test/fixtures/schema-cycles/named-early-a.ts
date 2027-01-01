// T-P6-802: schema constants of files that import each other. Node fails to load them, whichever comes first.
import { Schema } from "effect"
import { fromB } from "./named-early-b.ts"
export const baseA = Schema.String
export const x = Schema.Struct({ a: fromB })
export const reader = Schema.NullOr(x)
export const seven = (): number => 7
