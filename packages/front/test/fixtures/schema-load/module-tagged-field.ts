// T-P6-802
import * as S from "effect/Schema"
interface N { readonly _tag: "N"; readonly kids: readonly N[] }
export const N: S.Codec<N> = S.TaggedStruct("N", { kids: S.Array(S.suspend((): S.Codec<N> => N)) })
export const x = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", { k: S.suspend(() => N) })]).pipe(S.toTaggedUnion("_tag"))
export const seven = (): number => 7
