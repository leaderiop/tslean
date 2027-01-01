import * as S from "effect/Schema"
import { lateA } from "./module-late-a.ts"
export const lateB = S.Struct({ a: S.suspend((): typeof lateA => lateA) })
