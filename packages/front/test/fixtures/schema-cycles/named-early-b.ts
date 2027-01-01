import { Schema } from "effect"
import { baseA } from "./named-early-a.ts"
export const fromB = Schema.Struct({ a: baseA })
