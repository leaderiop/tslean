/** T-P6-308: chains with a `!` that are evaluated while the module loads. Node cannot load this module: `field` throws. */
import { calledMaybe, chosen, indexed, middle, tag } from "./input.ts"
export const skipped = middle(undefined)
export const claimed = middle({ b: { c: 3 }, xs: [], s: "", full: { c: 0 } })
export const field = middle({ xs: [], s: "", full: { c: 0 } })
export const element = indexed([], 0)
export const found = indexed([{ c: 4 }], 0)
export const noFunction = calledMaybe(undefined, 1)
export const noResult = calledMaybe(() => undefined, 1)
export const ofUnion = tag({ k: "x" })
export const ofMember = chosen("p")
export const noMember = chosen("q")
