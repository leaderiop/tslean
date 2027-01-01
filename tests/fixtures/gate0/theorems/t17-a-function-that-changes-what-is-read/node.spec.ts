import * as p from "./index.ts"
// ordinary callers: each function gives undefined for every call, and reads nothing that it keeps
const xs = [1, 2]
const o = { n: 1 }
const ys = [1]
console.log("during:", p.during(xs, (x) => { if (x < 5) xs.push(x + 1) }), "| fieldAfter:", p.fieldAfter(o, () => { o.n = 2 }), "| lengthAfter:", p.lengthAfter(ys, () => { ys.push(1) }))
