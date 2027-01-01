// T-P6-802
import { Schema } from "effect"
const parts: Schema.Top[] = [Schema.String]
const write = (to: Schema.Top[]): void => { to.unshift(Schema.optionalKey(Schema.Number)) }
write(parts)
export const x = Schema.Tuple(parts)
export const seven = (): number => 7
