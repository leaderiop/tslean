// T-P6-802
import { pipe, Schema } from "effect"
const parts: Schema.Top[] = [Schema.String]
pipe(parts, (to) => { to.unshift(Schema.optionalKey(Schema.Number)) })
export const x = Schema.Tuple(parts)
export const seven = (): number => 7
