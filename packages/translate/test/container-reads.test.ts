import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num } from "./support/value-printer.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

const recorded = recordings(import.meta.url)

/** T-TRK-58: the module-state scan reads which members only read a container from the catalogue's rows, which adds `flat`,
 * `toString` and `toLocaleString` to the hand-written list. The declarations that are accepted because of it agree with
 * Node, and a write that does reach the constant is refused: `gotRead` was accepted before, since the scan took a program
 * class's own `get()` for the built-in one. The rows also add the seven `Set` operations. A built-in set has no member that
 * reads one element, so they change nothing there; a program class that extends `Set` inherits them and has fields, and so
 * does every program class with `toString`. What keeps those writes counted is that only `new` of a built-in constructor is
 * an empty container (T-P6-170): a program class fills its own objects. */

const DIR = "packages/translate/test/fixtures/container-reads"
const REL = `${DIR}/input.ts`
const EXTRACTED = ["flatRead", "textRead", "localeRead", "dictRead", "replacedRead"]
const REFUSED = ["insideRead", "flattenedRead", "renamedRead", "fieldRead", "gotRead"]
/** The code writes the constant through a new object of a program class, which its own initializer or constructor filled. */
const REFUSED_CLASS = ["witnessRead", "unnamedRead", "aliasedRead", "printedRead", "localePrintedRead", "typedRead", "listedRead", "flatListedRead", "atListedRead", "groupedRead", "mappedRead"]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly statusOf: (name: string, rel?: string) => unknown }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const byName = new Map(outcomes.map((o) => [o.decl, { status: o.status, codes: o.codes }]))
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, statusOf: (name, rel = REL) => byName.get(`v:${rel}#${name}`) }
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

  it("a new object of a program class is no empty container, whatever built-in member it inherits (T-P6-170)", async () => {
    const { statusOf } = await fixture()
    const js = await node()
    expect(REFUSED_CLASS.map((name) => [name, statusOf(name), js[name]!(0)])).toEqual(REFUSED_CLASS.map((name) => [name, { status: "refused", codes: ["TSL-E217"] }, 90]))
  })

  it("a program class or variable that merges with a lib interface is no built-in constructor; a merged program interface changes nothing", async () => {
    const { statusOf } = await fixture()
    const rel = `${DIR}/script.ts`
    const refused = { status: "refused", codes: ["TSL-E217"] }
    const rows: readonly (readonly [string, unknown, number])[] = [
      ["scriptedRead", refused, 90],
      ["scriptedVariableRead", refused, 90],
      ["scriptedPrintedRead", refused, 90],
      ["scriptedReturnedRead", refused, 90],
      ["scriptedDictRead", { status: "extracted", codes: [] }, 26],
    ]
    // A script exports nothing: Node runs its text with one more line.
    const source = `${readFileSync(join(REPO, rel), "utf8")}\nconsole.log(JSON.stringify([${rows.map(([name]) => `${name}(0)`).join(", ")}]))`
    const run = runCommand(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module-typescript", "-e", source])
    expect(run).toMatchObject({ code: 0, stderr: "" })
    const js = JSON.parse(run.stdout) as readonly number[]
    expect(rows.map(([name], i) => [name, statusOf(name, rel), js[i]])).toEqual(rows)
  })
})
