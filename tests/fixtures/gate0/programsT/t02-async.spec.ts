import * as p from "./t02-async.ts"
for (const n of [-1, 0, 1, 2, 3]) for (const f of [p.seq, p.allTwo, p.caught, p.fin, p.loop]) await f(n).catch(() => undefined)
await p.readBetween({ v: 3 })
