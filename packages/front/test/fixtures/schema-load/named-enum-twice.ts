// T-P6-802
import { Schema } from "effect"
enum E { A = "a" }
enum E { B = 1e999 }
export const x = Schema.Enum(E)
export const seven = (): number => 7
