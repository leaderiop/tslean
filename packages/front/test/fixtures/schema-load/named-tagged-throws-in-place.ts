// T-P6-802
import { Schema } from "effect"
export const x = Schema.Union([Schema.TaggedStruct("A", {}), Schema.suspend((): Schema.TaggedStruct<"B", {}> => { throw new Error("thunk") })]).pipe(Schema.toTaggedUnion("_tag"))
export const seven = (): number => 7
