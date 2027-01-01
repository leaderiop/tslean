import { Schema } from "effect"
import { bothA } from "./named-both-a.ts"
export const bothB = Schema.Struct({ a: Schema.suspend((): typeof bothA => bothA) })
