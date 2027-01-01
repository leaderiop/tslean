// T-P6-802
import * as S from "effect/Schema"
import { open } from "./parts.ts"
open.push(S.Null)
export const x = S.Tuple(open)
export const seven = (): number => 7
