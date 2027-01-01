// T-P6-802
import * as S from "effect/Schema"
export const x = S.Union([S.TaggedStruct("A", {}), S.suspend((): S.TaggedStruct<"B", {}> => { throw new Error("thunk") })]).pipe(S.toTaggedUnion("_tag"))
export const seven = (): number => 7
