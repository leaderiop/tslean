// T-P6-288: the function that gives the schema calls only itself. Node ends with a stack overflow.
import * as S from "effect/Schema"

const again = (n: number): S.String => again(n)

export const endless = again(1)
export const wiring = S.String
