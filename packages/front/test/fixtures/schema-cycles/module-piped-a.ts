// T-P6-802: schema constants of files that import each other. `pipe` is no function of `Schema`: it runs the function that it is given.
import * as S from "effect/Schema"
import { pipe } from "effect"
import { pipedB } from "./module-piped-b.ts"
export const pipedA = S.String
export const piped = pipe(S.String, () => S.Struct({ a: pipedB }))
