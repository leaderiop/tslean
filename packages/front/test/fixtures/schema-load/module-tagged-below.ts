// T-P6-802
import * as S from "effect/Schema"
export const x = S.Union([S.TaggedStruct("A", {}), S.suspend(() => B)]).pipe(S.toTaggedUnion("_tag"))
export const B = S.TaggedStruct("B", {})
export const seven = (): number => 7
