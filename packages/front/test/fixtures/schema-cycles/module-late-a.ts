// T-P6-802: schema constants of files that import each other. Node loads them: each early name stands in a function that the schema keeps.
import * as S from "effect/Schema"
import { lateB } from "./module-late-b.ts"
export const lateA = S.String
const getB = (): typeof lateB => lateB
export const suspended = S.Struct({ a: S.suspend(() => lateB) })
export const byName = S.suspend(getB)
export const inFilter = S.String.check(S.makeFilter((s: string) => s !== String(lateB.ast)))
