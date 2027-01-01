import { resolve } from "node:path"
import { expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"
import { assembleReport, validateReport } from "../src/commands/verify.ts"
import type { ReportStep } from "../src/commands/verify.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-57: the verification report names, for each test `x instanceof Date`, the located reliance on realm assumption 7
 * it rests on (EL-COMP-007 §10, EL-COMP-013 §4). The project's TSIR is the front end's, recorded (T-P6-370), and it is really translated; only the Lean
 * introspection is a stand-in, so no Lean process runs. */

type Report = {
  declarations: { id: string; assumptions: string[] }[]
  assumptions: { id: string }[]
}

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/translate/test/fixtures/string-or-date-union"
const FILE = `${DIR}/input.ts`

it("each `instanceof Date` test is a realm-reliance entry of its declaration in the report, at the test", { timeout: 120_000 }, async () => {
  const { program, realmReliances } = await recorded(`${DIR}/tsconfig.json`)
  const modules = program.modules as readonly TsirModule[]
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
  const context = {
    root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances },
    modules,
    leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
    maps,
    intro: { kernel: { ok: true, checked: 0, error: null }, decls: [], hypotheses: [], theorems: [], lookalikes: [] },
  } as unknown as Parameters<typeof assembleReport>[0]
  const report = assembleReport(context, steps) as Report
  expect(validateReport(report)).toEqual([])
  const rests = (name: string): string[] => report.declarations.find((d) => d.id === `v:${FILE}#${name}`)!.assumptions.filter((a) => a.startsWith("a:realm.7."))
  const line = (name: string): number => program.modules.find((m) => m.path === FILE)!.functions.find((f) => f.name === name)!.span.line
  for (const name of ["isDate", "isNoDate", "maybeIsDate", "plainIsDate"]) {
    expect(rests(name), name).toEqual([`a:realm.7.${name}.1`])
    expect(report.assumptions.find((a) => a.id === `a:realm.7.${name}.1`), name).toMatchObject({ kind: "realm-reliance", level: "ASSUMED", decls: [`v:${FILE}#${name}`], source: { line: line(name) + 1 } })
  }
  // The test and the member call it guards are two reliances; `typeof` rests on none.
  expect(rests("timeOrLength")).toEqual(["a:realm.7.timeOrLength.1", "a:realm.7.timeOrLength.2"])
  expect(rests("isText")).toEqual([])
})
