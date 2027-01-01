// T-P6-802
import { Schema } from "effect"
const make = (): Schema.TaggedStruct<"B", {}> => { throw new Error("thunk") }
export const x = Schema.Union([Schema.TaggedStruct("A", {}), Schema.suspend(make)]).pipe(Schema.toTaggedUnion("_tag"))
export const seven = (): number => 7
