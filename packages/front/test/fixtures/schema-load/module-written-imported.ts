// T-P6-802
import * as S from "effect/Schema"
import { sharedShape } from "./parts.ts"
;(sharedShape as { a: unknown }).a = undefined
export const x = S.Struct(sharedShape)
export const seven = (): number => 7
