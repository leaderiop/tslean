import { resolve } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { zonelessProblem } from "@ts-lean/drt/without-runner"
import type { TsirModule } from "@ts-lean/tsir"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-54 (review F4): the corpus view `ts-lean drt` runs carries the oracle entries' `readsLocalTime`, so a zone-less
 * run of a program that reads local time meets `zonelessProblem` (refused outside UTC) instead of comparing Node in the
 * host's zone against an oracle that answers in UTC. The program is the DRT's date-zones fixture (every function reads
 * local time). Only a test under packages/cli may import the pipeline (check-lean-seam
 * rule (c)). */

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/drt/test/fixtures/date-zones"
const REL = `${FIXTURE}/input.ts`

let modules: readonly TsirModule[] = []

beforeAll(async () => {
  const { program } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
  modules = program.modules.filter((m) => m.path === REL)
}, 600000)

describe("the CLI's DRT corpus view of a program that reads local time (T-P6-54, review F4)", () => {
  it("every function carries readsLocalTime, so a zone-less run outside UTC is refused", () => {
    const { functions } = corpusFunctions(modules, REPO, { effects: "run" })
    expect(functions.length).toBeGreaterThan(1)
    expect(functions.filter((f) => f.readsLocalTime !== true).map((f) => f.key)).toEqual([])
    expect(zonelessProblem(functions, {}, "Europe/Berlin")).toMatch(/reads local time \(realm\.8\) and the run states no zone: the oracle answers in UTC/)
    expect(zonelessProblem(functions, {}, "UTC")).toBeNull()
  })
})
