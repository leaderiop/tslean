// T-P6-802: schema constants of files that import each other. `pipe` is no function of `Schema`: it runs the function that it is given.
import { pipe, Schema } from "effect"
import { pipedB } from "./named-piped-b.ts"
export const pipedA = Schema.String
export const piped = pipe(Schema.String, () => Schema.Struct({ a: pipedB }))
