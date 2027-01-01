// T-P6-288, T-P6-847: a function that gives one quiet expression is called above the schema that it reads, so the file never loads in Node.
import * as S from "effect/Schema"

const late = () => S.Struct({ a: after })

export const early = late()
export const after = S.String
