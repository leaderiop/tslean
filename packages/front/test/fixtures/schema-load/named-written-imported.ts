// T-P6-802
import { Schema } from "effect"
import { sharedShape } from "./parts.ts"
;(sharedShape as { a: unknown }).a = undefined
export const x = Schema.Struct(sharedShape)
export const seven = (): number => 7
