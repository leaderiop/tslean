import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-60 (H-18, EL-COMP-009 §8.1): `ts-lean drt` learns from the oracle's table which declarations can read the host
 * clock, so its run excludes their clock paths (the run itself: `packages/drt/test/clock-reads.test.ts`). */
const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURE = "packages/drt/test/fixtures/clock-reads"

describe("the DRT command's view of a program that reads the clock (T-P6-60)", () => {
  it("marks exactly the declarations whose run can read it", async () => {
    const { program } = await recorded(`${REPO}/${FIXTURE}/tsconfig.json`)
    const { functions } = corpusFunctions(program.modules, REPO)
    expect(functions.map((f) => [f.name, f.readsClock ?? false]).sort()).toEqual([["age", true], ["atLeast", true], ["dayOf", true], ["double", false], ["late", true], ["orNow", true]])
    // an unmarked declaration carries no key at all
    expect("readsClock" in functions.find((f) => f.name === "double")!).toBe(false)
  })
})
