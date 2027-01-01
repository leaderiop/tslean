// T-P6-802
import * as S from "effect/Schema"
const make = (): S.TaggedStruct<"B", {}> => { throw new Error("thunk") }
export const x = S.Union([S.TaggedStruct("A", {}), S.suspend(make)]).pipe(S.toTaggedUnion("_tag"))
export const seven = (): number => 7
