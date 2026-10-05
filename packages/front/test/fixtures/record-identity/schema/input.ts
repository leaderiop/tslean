import * as Schema from "effect/Schema"

const PairNum = Schema.Struct({ a: Schema.Number, b: Schema.Number })
const PairStr = Schema.Struct({ a: Schema.String, b: Schema.Number })
export function pairNum(p: typeof PairNum.Type): number {
  return p.a
}
export function pairStr(p: typeof PairStr.Type): number {
  return p.b
}
