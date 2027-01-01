// T-P6-810: the class is no constant, and Node stops at it. What reads it has a code.
import * as S from "effect/Schema"
const none: { readonly a?: S.String } = {}
class Made extends S.Class<Made>("Made")({ a: none.a! }) {}
export const x = S.Struct({ made: Made })
export const seven = (): number => 7
