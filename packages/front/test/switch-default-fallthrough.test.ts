import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/switch-default-fallthrough"
const REL = `${DIR}/input.ts`

/** T-CHK-32: the TSIR `switch` has one `default` slot, read after every case. A `default` that is not the last clause and
 * can reach its end continues into the NEXT clause in JavaScript, which the slot cannot say: the translation silently ran
 * the other body instead (`defaultMiddleFall`: Node 1011, Lean 1009). It is refused TSL-E235, exactly as a non-empty case
 * that falls through is. A default that jumps (`break`, `return`, `continue`, `throw`, an `if`/`else` whose branches all
 * jump) in any position, and a LAST default (with or without a `break`), are unchanged. An EMPTY default above a case shares
 * that case's body and is extracted (T-P6-324).
 *
 * The Node-vs-Lean rows of the extracted controls are in `packages/translate/test/loops.test.ts` (it spawns Lean). */
describe("T-CHK-32 a default that falls through into the next clause", () => {
  let outcomes!: Extraction["outcomes"], program!: Extraction["program"]
  let names!: string[]
  let REFUSED!: string[]
  let EXTRACTED!: string[]
  beforeEach(async () => {
    ;({ outcomes, program } = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot()))
    names = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => o.decl.slice(`v:${REL}#`.length))
    REFUSED = names.filter((n) => n.startsWith("refused"))
    EXTRACTED = names.filter((n) => !n.startsWith("refused"))
  })
  const outcomeOf = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const fixtureLines = async (): Promise<string[]> => (await import("node:fs")).readFileSync(`${repositoryRoot()}/${REL}`, "utf8").split("\n")

  it("the fixture holds the shapes the task names (a guard against an emptied fixture)", () => {
    expect(REFUSED).toEqual(["refusedMiddleFall", "refusedIfCompletes", "refusedIfNoElse", "refusedBeforeGroup", "refusedBlock", "refusedAfterTerminatingCase"])
    expect(EXTRACTED).toEqual([
      "lastWithBreak", "lastWithoutBreak", "lastEmpty",
      "middleBreak", "middleReturn", "middleContinue", "middleThrow", "middleIfElse", "middleNestedIf", "middleBetweenGroups", "middleFirst", "middleBlock", "middleNestedSwitch",
      "emptyDefaultAbove",
    ])
  })

  it("refuses a non-terminating default above a case, and a default ending in an `if` with a completing branch (TSL-E235)", () => {
    for (const name of ["refusedMiddleFall", "refusedIfCompletes"]) {
      expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
    }
  })

  it("refuses an `if` without `else`, a default before an empty-case group, a braced default that completes, and a default after a terminating case", () => {
    for (const name of ["refusedIfNoElse", "refusedBeforeGroup", "refusedBlock", "refusedAfterTerminatingCase"]) {
      expect(outcomeOf(name), name).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
    }
  })

  it("the refusal is located on the default clause that can fall, with the actionable hint", async () => {
    const lines = await fixtureLines()
    const diagnostics = program.diagnostics.filter((d) => d.code === "TSL-E235" && d.span.file === REL)
    // one located diagnostic per refused function, none for an extracted one
    expect(diagnostics).toHaveLength(REFUSED.length)
    for (const d of diagnostics) {
      expect(d.message).toContain("this default falls through into the next case")
      expect(lines[d.span.line - 1]!.trimStart(), `${d.span.line}`).toMatch(/^default:/)
    }
    const fnLine = (name: string): number => lines.findIndex((l) => l.startsWith(`export const ${name} =`)) + 1
    const spans = new Map(diagnostics.map((d) => [d.span.line, d]))
    for (const name of REFUSED) {
      const from = fnLine(name)
      const to = Math.min(...[...names.map(fnLine), lines.length + 1].filter((l) => l > from))
      expect([...spans.keys()].filter((line) => line > from && line < to), name).toHaveLength(1)
    }
  })

  it("extracts the controls: a last default with and without `break`, and a middle default that ends in a jump", () => {
    for (const name of EXTRACTED) {
      expect(outcomeOf(name), name).toMatchObject({ status: "extracted" })
    }
  })

  it("a middle default that jumps lowers to the single `default` slot of the switch, after the cases", () => {
    const mod = program.modules.find((m) => m.path === REL)!
    const fn = mod.functions.find((f) => f.name === "middleBreak")!
    const walk = (node: unknown, found: { cases: number; hasDefault: boolean }[]): void => {
      if (Array.isArray(node)) return void node.forEach((n) => walk(n, found))
      if (typeof node !== "object" || node === null) return
      const n = node as { k?: unknown; cases?: unknown[]; default?: unknown }
      if (n.k === "switch") found.push({ cases: n.cases!.length, hasDefault: n.default !== null })
      Object.values(node).forEach((v) => walk(v, found))
    }
    const found: { cases: number; hasDefault: boolean }[] = []
    walk(fn.body, found)
    expect(found).toEqual([{ cases: 2, hasDefault: true }])
  })
})
