// T-P6-802
import * as S from "effect/Schema"
import { other } from "./module-tagged-cycle-called-b.ts"
export const base = S.String
export const held = S.suspend(() => other)
export const x = S.toTaggedUnion("_tag")(S.Union([S.TaggedStruct("A", {}), held]))
export const seven = (): number => 7
