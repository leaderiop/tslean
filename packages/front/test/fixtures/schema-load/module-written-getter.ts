// T-P6-802
import * as S from "effect/Schema"
const shape = { a: S.String }
Object.defineProperty(shape, "a", { enumerable: true, get: (): never => { throw new Error("getter") } })
export const x = S.Struct(shape)
export const seven = (): number => 7
