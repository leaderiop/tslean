import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { decodeGoldens, type TsirModule } from "@ts-lean/tsir"
import type { GoldenManifest } from "../src/corpus.ts"
import { assembleReport, validateReport, type ReportStep } from "../src/commands/verify.ts"

/** The entry on the declaration files whose types a result believes (T-P6-554, EL-COMP-013 §4), read from the committed goldens,
 * whose program uses types of `effect`. Its statement names five files; the report has them all. */

const REPO = resolve(import.meta.dirname, "../../..")
const GOLDENS = join(REPO, "fixtures/golden/tsir")
const ID = "a:declared-types.1"

type Entry = { readonly id: string; readonly kind: string; readonly level: string; readonly scope: string; readonly statement: string; readonly modules: readonly string[]; files?: unknown }
type Report = { readonly assumptions: Entry[]; readonly declarations: readonly { readonly id: string; readonly assumptions: readonly string[] }[] }

const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))

const goldens = (edit: (manifest: Record<string, unknown>) => void = () => {}): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] } => {
  const manifest = JSON.parse(readFileSync(join(GOLDENS, "manifest.json"), "utf8")) as Record<string, unknown>
  edit(manifest)
  return decodeGoldens({ list: () => readdirSync(GOLDENS), read: (name) => (name === "manifest.json" ? JSON.stringify(manifest) : readFileSync(join(GOLDENS, name), "utf8")) })
}

const reportOf = (read: ReturnType<typeof goldens>): Report =>
  assembleReport({ root: REPO, lakeRoot: REPO, proofs: "TsLeanProofs", ...read, maps: [], leanModules: new Map(), intro: null, drt: null, proofBase: REPO, proofBuild: null } as Parameters<typeof assembleReport>[0], steps) as unknown as Report

let read: ReturnType<typeof goldens>
beforeAll(() => {
  read = goldens()
})

describe("the entry on the types that declaration files state", () => {
  it("is one entry of every module, on which each declaration rests, and has every file", () => {
    const report = reportOf(read)
    const entries = report.assumptions.filter(({ id }) => id.startsWith("a:declared-types"))
    expect(entries).toEqual([expect.objectContaining({ id: ID, kind: "external", level: "ASSUMED", scope: "module", files: read.manifest.declaredTypes })])
    expect(entries[0]!.modules).toHaveLength(read.modules.length)
    expect(report.declarations.filter(({ assumptions }) => !assumptions.includes(ID)).map(({ id }) => id).filter((id) => read.modules.some(({ path }) => id.includes(`:${path}#`) && !read.manifest.refused.some(({ decl }) => decl === id)))).toEqual([])

    const [effect, ...others] = read.manifest.declaredTypes!
    expect(others).toEqual([])
    expect(effect!.package).toMatch(/^effect@/)
    expect(effect!.files.length).toBeGreaterThan(5)
    const named = effect!.files.filter((file) => entries[0]!.statement.includes(file))
    expect(named).toEqual(effect!.files.slice(0, 5))
    expect(entries[0]!.statement).toContain(` and ${effect!.files.length - 5} more)`)
  })

  it("a report whose entry lacks the files, or has none, is refused, and so are files at another entry", () => {
    const problems = (edit: (report: Report) => void): readonly string[] => {
      const report = structuredClone(reportOf(read))
      edit(report)
      return validateReport(report).filter((problem) => problem.includes("files"))
    }
    const at = (report: Report): number => report.assumptions.findIndex(({ id }) => id === ID)
    const index = at(reportOf(read))
    const missing = [`report.assumptions[${index}].files: missing`]
    expect(problems(() => {})).toEqual([])
    expect(problems((report) => delete report.assumptions[at(report)]!.files)).toEqual(missing)
    expect(problems((report) => (report.assumptions[at(report)]!.files = []))).toEqual(missing)
    expect(problems((report) => (report.assumptions[at(report)]!.files = [{ package: "effect", files: [] }]))).toEqual(missing)
    const other = index === 0 ? 1 : 0
    expect(problems((report) => (report.assumptions[other]!.files = [{ package: null, files: ["a.d.ts"] }]))).toEqual([`report.assumptions[${other}].files: not for the entry ${reportOf(read).assumptions[other]!.id}`])
  })

  it("the manifest is read strictly", () => {
    const row = (value: unknown) => () => goldens((manifest) => (manifest.declaredTypes = [value]))
    expect(goldens((manifest) => delete manifest.declaredTypes).manifest.declaredTypes).toBeUndefined()
    expect(row({ package: null, files: ["a.d.ts"] })().manifest.declaredTypes).toEqual([{ package: null, files: ["a.d.ts"] }])
    expect(row({ package: 1, files: [] })).toThrow(/declaredTypes\[0\]\.package/)
    expect(row({ package: "p", files: [1] })).toThrow(/declaredTypes\[0\]\.files\[0\]/)
    expect(row({ package: "p" })).toThrow(/declaredTypes\[0\]/)
  })
})
