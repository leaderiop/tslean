import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { ModuleSourceMap } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"
import { assembleReport, type ReportStep } from "../src/commands/verify.ts"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { emittedForm, SOURCE_FORM } from "../src/pipeline/emitted-form.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const recorded = recordings(import.meta.url)

/** T-P6-609: code that is built out of a text can write an export of a CommonJS file, and the source does not show whether it does. The
 * claims name that, and here the code writes the export indeed: the comparison with Node must not pass the function. */

const WRITES = "for (const m of Object.values(process.getBuiltinModule('node:module')._cache)) if (m.filename.endsWith('r.js')) m.exports.x = 7"
const FILES = {
  "package.json": "{}\n",
  "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "es2024", module: "nodenext", moduleResolution: "nodenext", allowJs: true, checkJs: true, allowImportingTsExtensions: true, types: [] }, include: ["*.ts", "*.js"] }),
  "node.d.ts": "declare const require: (id: string) => any\n",
  "c.ts": "export const x: number = 5\n",
  "r.js": `const c = require("./c.ts")\nexports.x = c.x\nnew Function(${JSON.stringify(WRITES)})()\n`,
  "b.ts": `import { x } from "./r.js"\nexport const reads = (n: number): number => x + n\nexport const calls = (n: number): number => reads(n)\n`,
}
const dir = mkdtempSync(join(tmpdir(), "tsl-written-export-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const id = (name: string): string => `v:b.ts#${name}`
let modules: readonly TsirModule[]
let program: Awaited<ReturnType<typeof recorded>>["program"]
let realmReliances: Awaited<ReturnType<typeof recorded>>["realmReliances"]

beforeAll(async () => {
  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  ;({ program, realmReliances } = await recorded(join(dir, "tsconfig.json"), { root: dir }))
  modules = program.modules as readonly TsirModule[]
}, 120_000)

describe("an export that built code can write (T-P6-609)", () => {
  it("a theorem about a function that reads it, and one about its caller, list the entry, and the entry names the place and the export", () => {
    const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
    const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
    const lean = (name: string): string => maps.flatMap((m) => m.entries).find((e) => e.tsirId === id(name))!.lean
    const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
    const deps: Readonly<Record<string, readonly string[]>> = { reads: [], calls: [lean("reads")] }
    const report = assembleReport({
      root: dir, lakeRoot: dir, proofBase: dir, proofBuild: null, proofs: "TsLeanProofs",
      manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances },
      modules,
      leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])),
      maps,
      intro: {
        kernel: { ok: true, checked: 2, error: null },
        decls: Object.entries(deps).map(([name, uses]) => ({ lean: lean(name), present: true, deps: uses, opaques: [], stops: { reasons: [], operations: [], given: [], later: false } })),
        hypotheses: [],
        theorems: Object.keys(deps).map((name) => ({ name: `TsLeanProofs.${name}`, module: "TsLeanProofs", line: 1, axioms: ["propext"], about: [lean(name)], statement: "p", reaches: [], hides: [], full: null, hypotheses: [] })),
      },
    } as unknown as Parameters<typeof assembleReport>[0], steps) as { assumptions: { id: string; statement: string; decls: string[] }[]; theorems: { name: string; assumptions: string[] }[] }
    const entry = report.assumptions.find((a) => a.decls.includes(id("reads")) && a.statement.includes("under CommonJS an export is a member"))!
    expect(entry.statement).toContain("x (c.ts)")
    expect(entry.statement).toContain("the program may build code out of a text at r.js:3:5")
    for (const name of Object.keys(deps)) expect(report.theorems.find((t) => t.name === `TsLeanProofs.${name}`)!.assumptions, name).toContain(entry.id)
  })

  it("the comparison with Node finds that the export was written: both functions diverge", { timeout: 1_800_000 }, async () => {
    const oracleDir = mkdtempSync(join(tmpdir(), "tsl-written-export-oracle-"))
    try {
      const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: resolve(import.meta.dirname, "../../..") }, oracleDir)
      if ("unavailable" in oracle) throw new Error(oracle.unavailable)
      const { functions, codec, literals } = corpusFunctions([...modules], dir)
      const report = await runDrt({ functions, codec, literals, oracle, modules: modules.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })), seed: 0x609, casesPerFunction: 20, timeoutMs: 8000, profile: "test", maxShrinks: 20 })
      expect(report.verdict).toBe("fail")
      expect([...new Set(report.divergences.map((d) => d.key))].sort()).toEqual([id("calls"), id("reads")])
    } finally {
      rmSync(oracleDir, { recursive: true, force: true })
    }
  })
})

/** T-P6-627: the same, where the export stands in a `.ts` file that the project's compiler writes as CommonJS. Node makes an ES module of the source, whose exports nobody can write. */
describe("an export of a TypeScript file that built code can write (T-P6-627)", () => {
  it("the comparison finds the write where Node runs the output of the compiler, and cannot find it where it runs the sources", { timeout: 1_800_000 }, async () => {
    const root = mkdtempSync(join(tmpdir(), "tsl-written-export-ts-"))
    const work = mkdtempSync(join(tmpdir(), "tsl-written-export-form-"))
    const oracleDir = mkdtempSync(join(tmpdir(), "tsl-written-export-ts-oracle-"))
    try {
      const files = {
        "package.json": FILES["package.json"], "tsconfig.json": FILES["tsconfig.json"],
        "r.ts": `export const x: number = 5\nnew Function(${JSON.stringify(WRITES)})()\n`,
        "b.ts": FILES["b.ts"].replace("./r.js", "./r.ts"),
      }
      for (const [name, text] of Object.entries(files)) writeFileSync(join(root, name), text)
      const tsconfig = join(root, "tsconfig.json")
      const made = await recorded(tsconfig, { root })
      const own = made.program.modules as readonly TsirModule[]
      const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules: own, repository: resolve(import.meta.dirname, "../../..") }, oracleDir)
      if ("unavailable" in oracle) throw new Error(oracle.unavailable)
      const { functions, codec, literals } = corpusFunctions([...own], root)
      const output = await emittedForm({ tsconfig, sources: root, notEs: ["b.ts", "r.ts"], work, repository: resolve(import.meta.dirname, "../../..") })
      expect(output.sourcesRan).toBeUndefined()
      const diverging = async (form: typeof SOURCE_FORM): Promise<readonly string[]> => {
        const report = await runDrt({ functions: functions.map((f) => ({ ...f, modulePath: form.fileOf(f.modulePath) })), codec, literals, oracle, modules: own.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })), seed: 0x627, casesPerFunction: 20, timeoutMs: 8000, profile: "test", maxShrinks: 20 })
        expect(report.verdict).toBe(report.divergences.length === 0 ? "pass" : "fail")
        return [...new Set(report.divergences.map((d) => d.key))].sort()
      }
      expect(await diverging(output)).toEqual([id("calls"), id("reads"), "v:r.ts#x"])
      expect(await diverging(SOURCE_FORM)).toEqual([])
    } finally {
      for (const dir of [root, work, oracleDir]) rmSync(dir, { recursive: true, force: true })
    }
  })
})
