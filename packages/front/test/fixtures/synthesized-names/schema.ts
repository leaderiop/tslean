// T-P2-51: a Schema.Union alias mapped from its declaration TEXT whose member
// tags differ only by case: both variant records would spell `SUA`.
import * as Schema from "effect/Schema"

const SL = Schema.Struct({ _tag: Schema.Literal("a"), v: Schema.Number })
const SU2 = Schema.Struct({ _tag: Schema.Literal("A"), w: Schema.String })
const SU = Schema.Union([SL, SU2])
export type SU = typeof SU.Type
export const suOf = (n: number): SU => (n > 0 ? { _tag: "a", v: n } : { _tag: "A", w: `w${n}` })
export const suVal = (n: number): number => {
  const s = suOf(n)
  return s._tag === "a" ? s.v : s.w.length
}
export const suRow = (n: number): number => suVal(n) + 1
