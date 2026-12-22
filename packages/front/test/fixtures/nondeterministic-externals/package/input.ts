import { next, sink, source, twice, type Box } from "tsl-source"

export const delta = (): number => next() - next()
export const doubled = (n: number): number => twice(n) - twice(n)
// a hand-off is the older cause (R-External, TSL-E309): a value another name holds, or a receiver of an external's result
export const member = (): number => source().next()
export const handsOver = (b: Box): number => sink(b)
