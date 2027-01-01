import * as p from "./p032-nested-option.ts"
const m = new Map<string, number | undefined>([["a", undefined], ["b", 1]]); for (const k of ["a", "b", "c"]) p.mapGet(m, k)
for (const xs of [[], [undefined], [1, undefined, 5], [5]]) { p.find(xs); p.len(xs) }
p.opt({}); p.opt({ a: undefined }); p.nul(null); p.nul(undefined); p.spreadU({ a: undefined })
