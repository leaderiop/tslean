// T-P6-802
import * as S from "effect/Schema"
import "./writes-away.ts"
import { away } from "./parts.ts"
export const x = S.Tuple(away)
export const seven = (): number => 7
