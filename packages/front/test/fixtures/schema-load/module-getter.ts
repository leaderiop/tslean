// T-P6-802
import * as S from "effect/Schema"
interface Has { readonly schema: typeof S.String }
const has: Has = { get schema(): typeof S.String { throw new Error("getter") } }
export const x = has.schema
export const seven = (): number => 7
