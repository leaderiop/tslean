// T-P6-802
import { Schema } from "effect"
import { other } from "./named-tagged-cycle-called-b.ts"
export const base = Schema.String
export const held = Schema.suspend(() => other)
export const x = Schema.toTaggedUnion("_tag")(Schema.Union([Schema.TaggedStruct("A", {}), held]))
export const seven = (): number => 7
