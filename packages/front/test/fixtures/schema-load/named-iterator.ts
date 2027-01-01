// T-P6-802
import { Schema } from "effect"
class Bag extends Array<typeof Schema.String> { override *[Symbol.iterator](): ArrayIterator<typeof Schema.String> { throw new Error("iterator") } }
const bag: readonly (typeof Schema.String)[] = new Bag()
export const x = Schema.Union([...bag])
export const seven = (): number => 7
