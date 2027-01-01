import * as p from "./index.ts"
const a = p.stamp()
while (Date.now() === a);
let n = 0
for (let i = 0; i < 1e6; i++) if (!p.twiceD()) n++
console.log("stamp() === stamp(), a millisecond later:", a === p.stamp(), "| whole:", Number.isInteger(a), "| twiceD() is false in some of 1e6 calls:", n > 0)
