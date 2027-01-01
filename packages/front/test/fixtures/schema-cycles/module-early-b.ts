import * as S from "effect/Schema"
import { baseA } from "./module-early-a.ts"
export const fromB = S.Struct({ a: baseA })
