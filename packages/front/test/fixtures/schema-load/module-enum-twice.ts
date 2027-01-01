// T-P6-802
import * as S from "effect/Schema"
enum E { A = "a" }
enum E { B = 1e999 }
export const x = S.Enum(E)
export const seven = (): number => 7
