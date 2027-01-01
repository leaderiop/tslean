import * as S from "effect/Schema"
import { pipedA } from "./module-piped-a.ts"
export const pipedB = S.Struct({ a: S.suspend((): typeof pipedA => pipedA) })
