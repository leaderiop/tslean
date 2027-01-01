// T-P6-802
import { Schema } from "effect"
export const x = Schema.Union([Schema.TaggedStruct("A", {}), Schema.suspend(() => B)]).pipe(Schema.toTaggedUnion("_tag"))
export const B = Schema.TaggedStruct("B", {})
export const seven = (): number => 7
