import * as p from "./v05-names-of-node.ts"
for (const x of [new Map(), new Date(0), [], {}, null, 1]) { p.inMap(x); p.inDate(x); p.inAny(x); p.inList(x) }
