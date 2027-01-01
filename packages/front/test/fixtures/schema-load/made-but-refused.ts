// T-P6-810: Node makes each of these, and each has a code. The first two are a schema and something else: a program may read or call what was added. The others need
// the one value of a member that another file may write.
import * as S from "effect/Schema"
import * as Parts from "./parts.ts"
export const sized = S.String as S.String & { readonly size: number }
export const callable = S.String as S.String & ((text: string) => number)
export const lengthAway = S.String.check(S.isMinLength(Parts.sizes.least))
export const tagAway = S.Union([S.TaggedStruct(Parts.sizes.start, {}), S.TaggedStruct("b", {})]).pipe(S.toTaggedUnion("_tag"))
