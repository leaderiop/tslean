import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-TRK-58: the module-state scan reads which members only read a container from the catalogue's rows, which adds `flat`,
 * `toString` and `toLocaleString` to the hand-written list. The declarations that are accepted because of it agree with
 * Node, and a write that does reach the constant is refused: `gotRead` was accepted before, since the scan took a program
 * class's own `get()` for the built-in one. (The rows also add the seven `Set` operations: a set has no
 * member that reads one element, so no write through a set's element is ever taken as fresh, before or after.) */

const DIR = "packages/translate/test/fixtures/container-reads"
const REL = `${DIR}/input.ts`
const EXTRACTED = ["flatRead", "textRead", "localeRead"]
const REFUSED = ["insideRead", "flattenedRead", "renamedRead", "fieldRead", "gotRead"]
const num = (v: number): string => `(TsLean.JsNum.int (${v}))`

async function fixture(): Promise<{ readonly mod: TsirModule; readonly statusOf: (name: string) => unknown }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const byName = new Map(outcomes.map((o) => [o.decl, { status: o.status, codes: o.codes }]))
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, statusOf: (name) => byName.get(`v:${REL}#${name}`) }
}

type Read = (n: number) => number
const node = async (): Promise<Record<string, Read>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Read>

describe("a read of a fresh container that the catalogue classifies keeps it fresh (T-TRK-58)", () => {
  it("the constants beside such code are extracted, and agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, statusOf } = await fixture()
    const js = await node()
    for (const name of EXTRACTED) expect(statusOf(name), name).toEqual({ status: "extracted", codes: [] })
    const guards = EXTRACTED.flatMap((name) => [0, 7].map((n) => `#guard (match (${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}.${name} (ε := Empty) ${num(n)}).run with | some (.ok v) => decide (v = ${num(js[name]!(n))}) | _ => false)`))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a constant the code writes, or may write through a second name of the container, stays refused", async () => {
    const { statusOf } = await fixture()
    const js = await node()
    for (const name of REFUSED) {
      expect(statusOf(name), name).toEqual({ status: "refused", codes: ["TSL-E217"] })
      // Node reads the written value: accepting it would be a wrong translation.
      expect(js[name]!(0), name).toBe(90)
    }
  })
})
