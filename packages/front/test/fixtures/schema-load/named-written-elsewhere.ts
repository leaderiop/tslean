// T-P6-802
import { Schema } from "effect"
import "./writes-away.ts"
import { away } from "./parts.ts"
export const x = Schema.Tuple(away)
export const seven = (): number => 7
