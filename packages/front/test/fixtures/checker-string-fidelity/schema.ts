// T-P2-48: the Schema initializer TEXT path (T-P1-15/17) reads tags and keys
// from source text: a quoted literal there is cooked, never its body —
// `Schema.Literal("\uD800")` is one code unit, `"a\"b"` three.
import * as Schema from "effect/Schema"

const Lone = Schema.Struct({ _tag: Schema.Literal("\uD800"), n: Schema.Number })
const Quote = Schema.Struct({ _tag: Schema.Literal("a\"b,c"), m: Schema.Number })
const Bom = Schema.Struct({ _tag: Schema.Literal('\uFEFFx'), "key": Schema.Number })
const Pick = Schema.Union([Lone, Quote, Bom])
export type Pick = typeof Pick.Type
export const pickOf = (n: number): Pick => (n === 0 ? { _tag: "\uD800", n: 1 } : n === 1 ? { _tag: "a\"b,c", m: 2 } : { _tag: "\uFEFFx", key: 3 })
export const pickTag = (n: number): string => pickOf(n)._tag
export const pickEq = (n: number, s: string): boolean => pickOf(n)._tag === s
export const pickValue = (n: number): number => {
  const p = pickOf(n)
  if (p._tag === "\uD800") return p.n
  if (p._tag === "a\"b,c") return p.m
  return p.key
}
