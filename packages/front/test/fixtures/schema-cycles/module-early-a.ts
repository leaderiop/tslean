// T-P6-802: schema constants of files that import each other. Node fails to load them, whichever comes first.
import * as S from "effect/Schema"
import { fromB } from "./module-early-b.ts"
export const baseA = S.String
export const x = S.Struct({ a: fromB })
export const reader = S.NullOr(x)
export const seven = (): number => 7
