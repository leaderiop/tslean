import { describe } from "vitest"
import { removeMaterializedProjects, sweepShard } from "./support/lower-panic-sweep.ts"

/** T-P6-119: the contained-panic sweep of the `panic` fixture, but for the queries that `lower-panic.test.ts` and the other parts keep. */
removeMaterializedProjects()

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  sweepShard("lower-panic-queries")
})
