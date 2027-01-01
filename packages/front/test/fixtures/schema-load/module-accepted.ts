// T-P6-802
import * as S from "effect/Schema"
import { DAY } from "./parts.ts"
const label = (s: string): string => s + "!"
const v = "a"
export const title = label("x")
export const name = `${v}-b`
export const inner = S.String.annotate({ title })
export const x = S.Struct({ inner, other: S.String.pipe(S.brand(name)), day: S.Number.check(S.isLessThan(DAY)) })
export const seven = (): number => 7
