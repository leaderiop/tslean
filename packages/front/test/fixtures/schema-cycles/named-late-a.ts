// T-P6-802: schema constants of files that import each other. Node loads them: each early name stands in a function that the schema keeps.
import { Schema } from "effect"
import { lateB } from "./named-late-b.ts"
export const lateA = Schema.String
const getB = (): typeof lateB => lateB
export const suspended = Schema.Struct({ a: Schema.suspend(() => lateB) })
export const byName = Schema.suspend(getB)
export const inFilter = Schema.String.check(Schema.makeFilter((s: string) => s !== String(lateB.ast)))
