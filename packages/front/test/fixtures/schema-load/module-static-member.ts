// T-P6-802
import * as S from "effect/Schema"
const boom = (): string => { throw new Error("boom") }
class Titles { static title = boom() }
export const x = S.String.annotate({ title: Titles.title })
export const seven = (): number => 7
