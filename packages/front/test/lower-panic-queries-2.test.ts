import { describe } from "vitest"
import { removeMaterializedProjects, sweepShard } from "./support/lower-panic-sweep.ts"

/** T-P6-785: part 2 of the contained-panic sweep of the `panic` fixture (`PARTS_OF_PANIC`). */
removeMaterializedProjects()

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  sweepShard("lower-panic-queries-2")
})
