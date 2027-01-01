// T-P6-802
import { Schema } from "effect"
const parts: Schema.Top[] = [Schema.String]
parts.unshift(Schema.optionalKey(Schema.Number))
export const x = Schema.Tuple(parts)
export const seven = (): number => 7
