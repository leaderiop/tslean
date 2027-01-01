// T-P6-802
import { Schema } from "effect"
import { DAY } from "./parts.ts"
const label = (s: string): string => s + "!"
const v = "a"
export const title = label("x")
export const name = `${v}-b`
export const inner = Schema.String.annotate({ title })
export const x = Schema.Struct({ inner, other: Schema.String.pipe(Schema.brand(name)), day: Schema.Number.check(Schema.isLessThan(DAY)) })
export const seven = (): number => 7
