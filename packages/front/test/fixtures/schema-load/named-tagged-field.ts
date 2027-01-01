// T-P6-802
import { Schema } from "effect"
interface N { readonly _tag: "N"; readonly kids: readonly N[] }
export const N: Schema.Codec<N> = Schema.TaggedStruct("N", { kids: Schema.Array(Schema.suspend((): Schema.Codec<N> => N)) })
export const x = Schema.Union([Schema.TaggedStruct("A", {}), Schema.TaggedStruct("B", { k: Schema.suspend(() => N) })]).pipe(Schema.toTaggedUnion("_tag"))
export const seven = (): number => 7
