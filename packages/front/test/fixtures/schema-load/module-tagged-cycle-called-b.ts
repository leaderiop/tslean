// T-P6-802
import * as S from "effect/Schema"
import { base } from "./module-tagged-cycle-called.ts"
export const other = S.TaggedStruct("B", { a: S.suspend((): typeof base => base) })
