// T-P6-802
import { Schema } from "effect"
export const x = Schema.Tuple([Schema.optionalKey(Schema.String), Schema.Number])
export const seven = (): number => 7
