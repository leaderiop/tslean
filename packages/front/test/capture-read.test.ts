import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/capture-read/input.ts"

/** T-P0-34: the read half of R-Capture (spec 007 §9). A lambda reads a captured
 * local when it runs; the model reads the value the local had at creation. The
 * two differ exactly when the local is assigned again while the lambda can
 * still be called, which is refused TSL-E302 instead of extracted. */
describe("T-P0-34 R-Capture read half", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/capture-read/tsconfig.json", repositoryRoot()))
  })
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const message = (name: string) => program.diagnostics.find((d) => d.code === "TSL-E302" && d.message.includes(`"${name}"`))?.message

  it("refuses the probe: a closure read after the local is reassigned (expression and block body)", () => {
    expect(status("lateExpr")).toMatchObject({ status: "refused", codes: ["TSL-E302"] })
    expect(status("lateBlock")).toMatchObject({ status: "refused", codes: ["TSL-E302"] })
  })

  it("refuses every form of assignment after creation, in branches, loops, nested lambdas and parameters", () => {
    for (const name of ["lateCompound", "lateInBranch", "lateInLoop", "beforeInLoop", "lateNested", "lateParam", "lateViaUserCall"]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E302"] })
    }
  })

  it("sees destructuring and for-of assignments too (refused elsewhere as well, the read half is reported)", () => {
    for (const name of ["lateDestructure", "lateForOf"]) {
      expect(status(name)?.status, name).toBe("refused")
      expect(status(name)?.codes, name).toContain("TSL-E302")
    }
  })

  it("leaves function declarations and module-level bindings to their own refusals", () => {
    // A function declaration in a body is TSL-E232 (it cannot close over a local
    // read late); a module-level `let` is TSL-E231 and never reaches a closure.
    expect(status("nestedDecl")).toMatchObject({ status: "refused", codes: ["TSL-E232"] })
    expect(status("moduleCounter")).toMatchObject({ status: "refused", codes: ["TSL-E231"] })
  })

  it("names the local and says why", () => {
    const text = message("k")
    expect(text).toContain("reads the captured local")
    expect(text).toContain("created")
  })

  it("still extracts closures that never observe a later assignment", () => {
    for (const name of [
      "constCapture", "paramCapture", "assignedOnceBefore", "reassignedBeforeOnly", "inPlaceMap",
      "inPlaceBlockFilter", "inPlaceReduce", "loopLocal", "forLet", "nestedParam", "noCapture",
    ]) {
      expect(status(name), name).toMatchObject({ status: "extracted" })
    }
  })
})
