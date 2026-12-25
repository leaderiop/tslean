import { resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-200: an enum is the values of all its parts, whichever file declares them, and a part that is refused (a number, `1e999`,
 * a contained checker panic) refuses it at every use, as the same enum written in one part is. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/merged-enum-refused-part"

const outcomeIn = (extraction: Extraction, file: string, name: string): string => {
  const row = extraction.outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}` || o.decl === `t:${DIR}/${file}#${name}`)
  return row === undefined ? "absent" : [row.status, ...row.codes].join(" ")
}
const typesIn = (extraction: Extraction, file: string) => extraction.program.modules.find((m) => m.path === `${DIR}/${file}`)!.types
/** The values of every declaration of one name in a module (none when the module declares none). */
const valuesIn = (extraction: Extraction, file: string, name: string) => typesIn(extraction, file).filter((d) => d.name === name).map((d) => (d.k === "enum" ? d.members : d.k))

describe("a merged enum with a refused part is refused as a whole (T-P6-200)", () => {
  let extraction!: Extraction
  beforeEach(async () => {
    extraction = await extractCached(`${DIR}/tsconfig.json`, REPO)
  })
  const outcome = (file: string, name: string) => outcomeIn(extraction, file, name)
  const values = (file: string, name: string) => valuesIn(extraction, file, name)

  it.each([
    ["TSL-E218", "InfOne", ["infOne"]],
    ["TSL-E218", "InfLast", ["infLast", "infKeys"]],
    ["TSL-E218", "InfFirst", ["infFirst"]],
    ["TSL-E114", "LateOne", ["lateOne"]],
    ["TSL-E114", "LateLast", ["lateLast", "lateMember"]],
    ["TSL-E114", "LateFirst", ["lateFirst"]],
    ["TSL-E114", "Bare", ["bareMember"]],
  ])("refuses %s the enum %s and its uses %j, and declares nothing for it", (code, name, uses) => {
    for (const decl of [name, ...uses]) expect(outcome("input.ts", decl), decl).toBe(`refused ${code}`)
    expect(values("input.ts", name)).toEqual([])
  })

  it("keeps an enum merged with a namespace", () => {
    expect(values("input.ts", "Tone")).toEqual([["low"]])
    expect(outcome("input.ts", "tone")).toBe("extracted")
  })

  it("declares the values of the parts in two scripts, in each of them", () => {
    for (const file of ["global-a.ts", "global-b.ts"]) expect(values(file, "Glob"), file).toEqual([["g1", "ab", "g2"]])
    expect(outcome("global-a.ts", "globA")).toBe("extracted")
    expect(outcome("global-b.ts", "globB")).toBe("extracted")
  })

  it("declares the values a `declare module` block adds", () => {
    expect(values("augmented.ts", "Aug")).toEqual([["a1", "a2"]])
    expect(outcome("augmented.ts", "aug")).toBe("extracted")
  })

  it.each([
    ["TSL-E114", "global-a.ts", "GlobNum", ["globNumA", "globNumMemberA", "globNumOtherA"]],
    ["TSL-E114", "global-b.ts", "GlobNum", ["globNumB"]],
    ["TSL-E218", "global-a.ts", "GlobInf", ["globInfA"]],
    ["TSL-E218", "global-b.ts", "GlobInf", ["globInfB"]],
    ["TSL-E114", "augmented.ts", "AugNum", ["augNum"]],
    ["TSL-E218", "augmented.ts", "AugInf", ["augInf"]],
  ])("refuses %s, in %s, the enum %s with a refused part in either file, and its uses %j", (code, file, name, uses) => {
    for (const decl of [name, ...uses]) expect(outcome(file, decl), decl).toBe(`refused ${code}`)
    expect(values(file, name)).toEqual([])
  })
})

describe("a panic at one part of a merged enum sets every part aside (T-P6-200)", () => {
  /** Extract `panic.ts` with one panic, at the `n`-th read of a member's value by the collection (0: none). */
  async function extractWithPanic(n: number): Promise<{ readonly extraction: Extraction; readonly reads: number }> {
    let reads = 0
    probeNativeReads(() => {
      const stack = new Error().stack ?? ""
      if (!stack.includes("collectTypeDeclsOnce") || !/at (?:Object\.)?typeAt /.test(stack)) return
      if (++reads === n) throw new Error("injected checker panic")
    })
    try {
      return { extraction: await extractProgram(`${DIR}/tsconfig.panic.json`, { repoRoot: REPO }), reads }
    } finally {
      probeNativeReads(undefined)
    }
  }

  it("without a panic both parts are declared", async () => {
    const { extraction } = await extractWithPanic(0)
    expect(valuesIn(extraction, "panic.ts", "Split")).toEqual([["a", "b"]])
    for (const name of ["split", "splitA", "splitB", "whole"]) expect(outcomeIn(extraction, "panic.ts", name), name).toBe("extracted")
  })

  it("whichever read of the enum panics, once, both parts are refused TSL-E241 and no use is admitted", async () => {
    const hit: number[] = []
    for (let n = 1; n <= (await extractWithPanic(0)).reads; n++) {
      const { extraction } = await extractWithPanic(n)
      // A panic at `Whole` leaves `Split` alone.
      if (outcomeIn(extraction, "panic.ts", "Whole") !== "typeOnly") {
        expect(valuesIn(extraction, "panic.ts", "Split")).toEqual([["a", "b"]])
        continue
      }
      hit.push(n)
      expect(valuesIn(extraction, "panic.ts", "Split"), `read ${n}`).toEqual([])
      expect(extraction.program.diagnostics.filter((d) => d.code === "TSL-E241" && d.message.includes("type declaration Split")).map((d) => d.span.line).sort(), `read ${n}`).toEqual([3, 4])
      expect(outcomeIn(extraction, "panic.ts", "split"), `read ${n}`).toBe("refused TSL-E241")
      for (const use of ["splitA", "splitB"]) expect(outcomeIn(extraction, "panic.ts", use), `read ${n}`).toBe("refused TSL-E114")
      expect(outcomeIn(extraction, "panic.ts", "whole"), `read ${n}`).toBe("extracted")
    }
    // The name of each part, and the two values as each part reads them.
    expect(hit.length).toBeGreaterThanOrEqual(6)
  })
})
