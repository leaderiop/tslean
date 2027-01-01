import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeGoldens, type TsirModule } from "@ts-lean/tsir"
import type { GoldenManifest } from "../src/corpus.ts"
import { assembleReport, type ReportStep } from "../src/commands/verify.ts"

/** The entry on the installed `effect` (T-P6-804, EL-COMP-013 §4): the report says it with the version, which only the manifest has. */

const REPO = resolve(import.meta.dirname, "../../..")
const GOLDENS = join(REPO, "fixtures/golden/tsir")
const ID = "a:installed-effect.1"
const ENTRY = { id: ID, k: "external", note: "the note of the module" }
const SAME = "the installed effect@4.0.0-rc.117 has the code of the published release that our rows were written for, in every module that they reach; we assume that it behaves as they say"
const OTHER = "the installed effect@4.9.9 is not a copy that we compared with our rows; we assume that it behaves as they say"

const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))

/** The goldens with `installedEffect` as given, and the entry on each module. */
const goldens = (installedEffect: unknown): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] } => {
  const { installedEffect: _, ...manifest } = JSON.parse(readFileSync(join(GOLDENS, "manifest.json"), "utf8")) as Record<string, unknown>
  const given = JSON.stringify(installedEffect === undefined ? manifest : { ...manifest, installedEffect })
  const read = decodeGoldens({ list: () => readdirSync(GOLDENS), read: (name) => (name === "manifest.json" ? given : readFileSync(join(GOLDENS, name), "utf8")) })
  const span = (file: string) => ({ file, start: 0, end: 0, line: 1, column: 1 })
  return { ...read, modules: read.modules.map((module) => ({ ...module, assumptions: [...module.assumptions.filter(({ id }) => id !== ID), { ...ENTRY, span: span(module.path) }] }) as unknown as TsirModule) }
}

describe("the entry on the installed `effect`", () => {
  const entriesOf = (installedEffect: unknown) => {
    const read = goldens(installedEffect)
    const report = assembleReport({ root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs", ...read, maps: [], leanModules: new Map(), intro: null, drt: null, proofBase: REPO, proofBuild: null } as Parameters<typeof assembleReport>[0], steps) as unknown as {
      readonly assumptions: readonly { readonly id: string; readonly statement: string; readonly modules: readonly string[] }[]
    }
    return { modules: read.modules.length, entries: report.assumptions.filter(({ id }) => id === ID) }
  }

  it.each([
    ["the release", [{ version: "4.0.0-rc.117", says: "has the code of the published release that our rows were written for, in every module that they reach" }], SAME],
    ["a release that was compared later", [{ version: "4.1.2", says: "was compared with our rows on 2027-01-01" }], "the installed effect@4.1.2 was compared with our rows on 2027-01-01; we assume that it behaves as they say"],
    ["another copy", [{ version: "4.9.9", says: "is not a copy that we compared with our rows" }], OTHER],
    ["two copies", [{ version: "4.0.0-rc.117", says: "has the code of the published release that our rows were written for, in every module that they reach" }, { version: "4.9.9", says: "is not a copy that we compared with our rows" }], `${SAME}. ${OTHER}`],
    ["an older manifest", undefined, ENTRY.note],
  ])("%s: one entry of every module, with its words", (_, installed, statement) => {
    const { modules, entries } = entriesOf(installed)
    expect(entries).toEqual([expect.objectContaining({ id: ID, kind: "external", level: "ASSUMED", scope: "module", statement })])
    expect(entries[0]!.modules).toHaveLength(modules)
  })

  it("the manifest is read strictly", () => {
    expect(() => goldens([{ version: 4, says: "has the code of the published release that our rows were written for, in every module that they reach" }])).toThrow(/installedEffect\[0\]\.version/)
    expect(() => goldens([{ version: "4.9.9", says: false }])).toThrow(/installedEffect\[0\]\.says/)
    expect(() => goldens([{ version: "4.9.9" }])).toThrow(/installedEffect\[0\]/)
  })
})
