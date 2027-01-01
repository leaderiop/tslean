import * as S from "effect/Schema"
import { runA } from "./module-run-a.ts"
export const runB = S.Struct({ a: S.suspend((): typeof runA => runA) })
