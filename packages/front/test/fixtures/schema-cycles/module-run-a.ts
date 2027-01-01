// T-P6-802: schema constants of files that import each other. `mapFields` runs its function at once: Node fails where `run-b` is the first.
import * as S from "effect/Schema"
import { runB } from "./module-run-b.ts"
export const runA = S.String
export const mapped = S.Struct({ a: S.String }).mapFields((f) => ({ ...f, b: runB }))
