// T-P6-802: schema constants of files that import each other. One read is kept and the other is not.
import * as S from "effect/Schema"
import { bothB } from "./module-both-b.ts"
export const bothA = S.String
export const both = S.Struct({ a: S.suspend(() => bothB), b: S.NullOr(bothB) })
