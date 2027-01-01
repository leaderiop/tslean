// T-P6-802
import * as S from "effect/Schema"
import { other } from "./module-tagged-cycle-b.ts"
export const base = S.String
export const x = S.Union([S.TaggedStruct("A", {}), S.suspend(() => other)]).pipe(S.toTaggedUnion("_tag"))
export const seven = (): number => 7
