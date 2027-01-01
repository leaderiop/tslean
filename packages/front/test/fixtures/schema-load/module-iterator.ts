// T-P6-802
import * as S from "effect/Schema"
class Bag extends Array<typeof S.String> { override *[Symbol.iterator](): ArrayIterator<typeof S.String> { throw new Error("iterator") } }
const bag: readonly (typeof S.String)[] = new Bag()
export const x = S.Union([...bag])
export const seven = (): number => 7
