// T-P6-802
import { Schema } from "effect"
import { other } from "./named-tagged-cycle-b.ts"
export const base = Schema.String
export const x = Schema.Union([Schema.TaggedStruct("A", {}), Schema.suspend(() => other)]).pipe(Schema.toTaggedUnion("_tag"))
export const seven = (): number => 7
