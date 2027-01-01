// T-P6-810: the class is no constant, and Node stops at it. What reads it has a code.
import { Schema } from "effect"
const none: { readonly a?: Schema.String } = {}
class Made extends Schema.Class<Made>("Made")({ a: none.a! }) {}
export const x = Schema.Struct({ made: Made })
export const seven = (): number => 7
