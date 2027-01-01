// T-P6-802
import * as S from "effect/Schema"
type Fields = { readonly a: typeof S.String }
const fields: Fields = { get a(): typeof S.String { throw new Error("getter") } }
export const x = S.Struct(fields)
export const seven = (): number => 7
