// T-P6-802
import { Schema } from "effect"
export const bad = Schema.Tuple([Schema.optionalKey(Schema.String), Schema.Number])
export const x = Schema.Struct({ bad: Schema.NullOr(bad) })
export const seven = (): number => 7
