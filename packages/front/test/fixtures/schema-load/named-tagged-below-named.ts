// T-P6-802
import { Schema } from "effect"
export const held = Schema.suspend(() => B)
export const x = Schema.Union([Schema.TaggedStruct("A", {}), held]).pipe(Schema.toTaggedUnion("_tag"))
export const B = Schema.TaggedStruct("B", {})
export const seven = (): number => 7
