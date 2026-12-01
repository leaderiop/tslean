// T-P2-51: a Schema.Union alias mapped from its declaration TEXT whose member
// tags differ only by case: both variant records would spell `SUA`.
import * as Schema from "effect/Schema"
import * as Data from "effect/Data"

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

// A Schema.Union refused after its first member chose its variant name (`BadUP`): the refusal releases the name, so the
// union `Bad`, whose variant `UP` spells it too and is mapped later, keeps the readable name.
const BP = Schema.Struct({ _tag: Schema.Literal("p"), a: Schema.Number })
const Tag = "N"
const TN = Schema.TaggedStruct(Tag, { n: Schema.Number })
const BQ = Schema.TaggedStruct("q", { inner: TN })
const BadU = Schema.Union([BP, BQ])
export type BadU = typeof BadU.Type
export type Bad = { readonly kind: "UP"; readonly z: number } | { readonly kind: "y"; readonly w: number }
export const bad = (b: Bad): number => (b.kind === "UP" ? b.z : b.w)

// A user data CLASS named like the synthesized enum of `"k" | "l"`, declared after an interface that maps that enum first.
export type KL = "k" | "l"
export interface UsesKL { readonly v: KL }
export class EnumKL extends Data.TaggedError("EnumKL")<{ readonly k: number }> {}
export const kl = (e: KL): string => e
export const klErr = (e: EnumKL): number => e.k
export const usesKL = (u: UsesKL): string => u.v
export const klRow = (n: number): string => `${kl(n > 0 ? "k" : "l")}${usesKL({ v: n > 1 ? "k" : "l" })}${bad(n > 0 ? { kind: "UP", z: n } : { kind: "y", w: 7 })}`
