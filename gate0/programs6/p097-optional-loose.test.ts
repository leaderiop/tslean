import * as p from "./p097-optional-loose.ts"
const und = { a: undefined, b: undefined }
for (const o of [{}, und, { a: 2 }, { b: "x" }, { a: 2, b: "x" }]) { p.merge(o); p.mergeText(o); p.typed(o); p.dfl(o); p.req(o); p.cond(o, true); p.cond(o, false); for (const q of [{}, und, { a: 3 }]) p.twice(o, q) }
p.part({}); p.part({ x: undefined }); p.part({ x: 4 }); p.condAnd(1, true); p.condAnd(1, false)
