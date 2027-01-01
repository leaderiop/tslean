// T-P6-802
import { Schema } from "effect"
const boom = (): string => { throw new Error("boom") }
class Titles { static title = boom() }
export const x = Schema.String.annotate({ title: Titles.title })
export const seven = (): number => 7
