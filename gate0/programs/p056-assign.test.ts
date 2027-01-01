import * as p from "./p056-assign.ts"
for (const k of ["a", "b", "c", "1", "__proto__", ""]) p.dyn(k)
p.assignNew({ x: 1 }, { y: 2 })
