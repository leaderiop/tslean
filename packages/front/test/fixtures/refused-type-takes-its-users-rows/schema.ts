import { Schema } from "effect"
export const isLabel = Schema.is(Schema.String)
export const ask = (x: string): boolean => isLabel(x)
