import * as S from "effect/Schema"
import { bothA } from "./module-both-a.ts"
export const bothB = S.Struct({ a: S.suspend((): typeof bothA => bothA) })
