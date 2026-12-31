import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { defectLog } from "../../translate/test/support/no-defects.ts"
import { MOST_DEFECTS, plant, plantOutside, tableThrowingIn } from "../../translate/test/support/planted.ts"
import { run as runAnalyzeCommand } from "../src/commands/analyze.ts"
import type { runAnalyze } from "../src/commands/analyze.ts"
import { runDrtCommand } from "../src/commands/drt.ts"
import { runTranslate } from "../src/commands/translate.ts"
import { runVerify } from "../src/commands/verify.ts"
import { readTsirGoldens } from "../src/corpus.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { failingOnDefects } from "../src/pipeline/defects.ts"
import { buildProgramOracle, processProgramOracle, processProgramOracleAsync } from "../src/pipeline/oracle-build.ts"
import { corpusTarget, projectTarget } from "../src/pipeline/target.ts"
import { REPO } from "./support/verify-run.ts"

/** T-P6-464: an error of the translator itself is said on standard error by every command that meets it, and the command ends with 4, also
 * where a refusal lets it pass. */

const root = mkdtempSync(join(tmpdir(), "tsl-defect-"))
const project = join(root, "project")
const TSCONFIG = join(project, "tsconfig.json")
const TSIR = join(root, "extracted/tsir")
/** More functions than the limit, each with a counterexample. */
const MANY = join(root, "many-functions/tsconfig.json")
const REFUSED = join(root, "two-modules/tsconfig.json")
const REFUSED_TSIR = join(root, "refused/tsir")
afterAll(() => rmSync(root, { recursive: true, force: true }))

const BROKEN = "v:m.ts#broken"
const EQ = "v:apps/matcher-union.ts#eq"
/** No declaration of a program: nothing throws. */
const NONE = "v:m.ts#none"
const said = (id: string): string => `ts-lean internal error: TSL-E599 ${id}: a defect of ts-lean, not of the program: planted`

beforeAll(async () => {
  mkdirSync(project)
  writeFileSync(TSCONFIG, JSON.stringify({ compilerOptions: { strict: true, target: "es2022", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["m.ts"] }))
  writeFileSync(join(project, "m.ts"), "export const broken = (n: number): number => n + 1\nexport const user = (n: number): number => broken(n)\nexport const other = (n: number): number => n * 2\n")
  const extract = async (tsconfig: string, workspace: string): Promise<void> => {
    const target = projectTarget(REPO, tsconfig, { workspace: join(root, workspace), namespace: "TsLeanProject", proofs: null })
    if ("problem" in target) throw new Error(target.problem)
    expect((await target.extract()).status).toBe("pass")
  }
  await extract(TSCONFIG, "extracted")
  mkdirSync(join(MANY, ".."))
  writeFileSync(MANY, readFileSync(TSCONFIG, "utf8"))
  writeFileSync(join(MANY, "../m.ts"), Array.from({ length: MOST_DEFECTS + 1 }, (_, i) => `export const f${String(i).padStart(2, "0")} = (xs: readonly number[], i: number): number => xs[i]! + ${i}\n`).join(""))
  await extract(MANY, "many")
  const refused = join(REFUSED, "..")
  mkdirSync(refused)
  writeFileSync(join(refused, "tsconfig.json"), readFileSync(TSCONFIG, "utf8").replace("m.ts", "*.ts"))
  // Two modules of one Lean name.
  for (const file of ["a-b.ts", "a_b.ts"]) writeFileSync(join(refused, file), "export const one = (xs: readonly number[], i: number): number => xs[i]!\n")
  await extract(REFUSED, "refused")
}, 60_000)

/** What a command does when the translator throws in the declaration `id`, in several, or outside of any (`null`): its exit code and the
 * lines on each stream. */
function met(id: string | readonly string[] | null, run: () => Promise<number>): ReturnType<typeof meet> {
  const meeting = meet(id, run)
  going = meeting.catch(() => {})
  return meeting
}

/** The last command. A row that has run out of time leaves it running, and its planted error and the console are those of the whole file:
 * the next row begins after it, and after those that the row starts when it goes on (T-P6-534). */
let going: Promise<unknown> = Promise.resolve()
afterEach(async () => {
  for (let last: unknown; last !== going; await new Promise((resolve) => setTimeout(resolve, 0))) await (last = going)
}, 300_000)

async function meet(id: string | readonly string[] | null, run: () => Promise<number>): Promise<{ readonly code: number; readonly out: readonly string[]; readonly err: readonly string[] }> {
  const out: string[] = []
  const err: string[] = []
  const keep = (lines: string[]) => (...parts: unknown[]): void => void lines.push(parts.map(String).join(" "))
  const spies = [vi.spyOn(console, "log").mockImplementation(keep(out)), vi.spyOn(console, "error").mockImplementation(keep(err))]
  const error = (): Error => new TypeError("planted")
  const { stop } = id === null ? plantOutside(error) : plant(new Map([id].flat().map((d) => [d, { at: "named", error: id === d ? () => new Error("planted") : error }])))
  try {
    return { code: await run(), out, err }
  } finally {
    stop()
    for (const spy of spies) spy.mockRestore()
    defectLog.splice(0)
  }
}

const written = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined

/** A toolchain whose build fails without a word: what `verify` says is then of the other steps. */
const toolchain: LeanToolchain = { id: "recorded:none", build: () => ({ exit: 1, diagnostics: [], lines: [] }), elaborate: () => ({ exit: 1, diagnostics: [], lines: [] }), inspect: () => ({ exit: 1, diagnostics: [], lines: [], report: null }), version: () => "" }

describe("a defect of ts-lean in one declaration (T-P6-464)", () => {
  it("translate says it on standard error and ends with 4; the rest is written, and without it the program ends with 0", async () => {
    const run = (...more: string[]) => () => runTranslate(["--tsir", TSIR, "--out", join(root, "lean"), "--namespace", "TsLeanProject", ...more])
    const { code, out, err } = await met(BROKEN, run())
    expect({ code, err }).toEqual({ code: 4, err: [said(BROKEN)] })
    expect(out).toContainEqual(expect.stringMatching(/TSL-E599 v:m\.ts#broken: refused by the translator$/))
    expect(out).toContainEqual(expect.stringMatching(/TSL-E507 v:m\.ts#user: refused by the translator$/))
    expect(readFileSync(join(root, "lean/TsLeanProject/M.lean"), "utf8")).toMatch(/def other\b/)
    // The command before is forgotten.
    expect(await met(NONE, run())).toMatchObject({ code: 0, err: [] })
    // Stale files (3) do not hide it.
    expect((await met(BROKEN, run("--check"))).code).toBe(4)
  })

  it.each([["verify", []], ["verify --gate", ["--gate"]]])("%s fails its translation step at the declaration, in the report too, and ends with 4", { timeout: 120_000 }, async (_, more) => {
    const run = (report: string) => () => runVerify([...more, "--root", REPO, "--project", TSCONFIG, "--workspace", join(root, "ws"), "--report", join(root, report)], { toolchain: () => toolchain })
    const { code, err } = await met(BROKEN, run("report.json"))
    expect({ code, err }).toEqual({ code: 4, err: [said(BROKEN)] })
    const report = JSON.parse(readFileSync(join(root, "report.json"), "utf8"))
    expect(report.verdict).toBe("fail")
    expect(report.steps[1]).toMatchObject({ step: "translate", status: "fail", failures: [{ message: said(BROKEN), lean: null, theorem: null, ts: [{ decl: BROKEN, line: 1 }] }] })
    expect(report.steps[1].failures[0].ts[0].file).toMatch(/m\.ts$/)
    expect(report.declarations.find((d: { id: string }) => d.id === BROKEN).translation).toMatchObject({ status: "refused", codes: ["TSL-E599"] })
    // Without it the step passes, and the build decides.
    expect(await met(NONE, run("without.json"))).toMatchObject({ code: 1, err: [] })
    expect(JSON.parse(readFileSync(join(root, "without.json"), "utf8")).steps[1]).toMatchObject({ step: "translate", status: "pass", failures: [] })
  })

  it("a type that meets one is said, refused and counted with what uses it (T-P6-772)", { timeout: 120_000 }, async () => {
    const typed = join(root, "typed/tsconfig.json")
    mkdirSync(join(typed, ".."))
    writeFileSync(typed, readFileSync(TSCONFIG, "utf8"))
    writeFileSync(join(typed, "../m.ts"), "export interface Part { readonly n: number }\nexport interface Whole { readonly part: Part }\nexport const user = (w: Whole): number => w.part.n\nexport const other = (p: Part): number => p.n\n")
    const run = (report: string) => () => runVerify(["--root", REPO, "--project", typed, "--workspace", join(root, "typed-ws"), "--report", join(root, report)], { toolchain: () => toolchain })
    const read = (report: string) => JSON.parse(readFileSync(join(root, report), "utf8"))
    // The shape of `Whole` asks for `Part`.
    const stop = tableThrowingIn("formOf", "get", (key) => key === "t:m.ts#Part")
    const { code, err } = await met(NONE, run("typed.json")).finally(stop)
    expect({ code, err }).toEqual({ code: 4, err: [said("t:m.ts#Whole").replace("planted", "planted in formOf")] })
    const { verdict, steps, summary, declarations } = read("typed.json")
    expect({ verdict, status: steps[1].status, decl: steps[1].failures[0].ts[0].decl }).toEqual({ verdict: "fail", status: "fail", decl: "t:m.ts#Whole" })
    expect(Object.fromEntries(declarations.map((d: { id: string; translation: { status: string; codes: string[] } }) => [d.id, d.translation.codes[0] ?? d.translation.status]))).toEqual({
      "t:m.ts#Part": "translated", "t:m.ts#Whole": "TSL-E599", "v:m.ts#other": "translated", "v:m.ts#user": "TSL-E507",
    })
    expect(summary).toMatchObject({ declarations: 4, translated: 2, translationRefused: 2 })
    expect(await met(NONE, run("typed-without.json"))).toMatchObject({ code: 1, err: [] })
    expect(read("typed-without.json").summary).toMatchObject({ translated: 4, translationRefused: 0 })
  })

  it("the corpus fails its translation step for the defect itself, beside the stale files", async () => {
    const target = corpusTarget(REPO, { lakeRoot: REPO, proofs: "TsLeanProofs" })
    let step: ReturnType<typeof target.translate> | undefined
    await met(EQ, async () => ((step = target.translate(null, new Map())), 0))
    expect(step!.status).toBe("fail")
    expect(step!.failures.at(-1)).toMatchObject({ message: said(EQ), ts: [{ decl: EQ, file: expect.stringMatching(/apps\/matcher-union\.ts$/) }] })
  })

  it("drt compares nothing and ends with 4", async () => {
    // Nothing else is asked for: without the error this run ends with 2 at once.
    expect(await met(EQ, () => runDrtCommand(["--root", REPO, "--no-build", "--out", join(root, "drt"), "--only", "v:none"]))).toEqual({ code: 4, err: [said(EQ)], out: [] })
  })

  it("the oracle of a program says it", async () => {
    const { modules } = readTsirGoldens(TSIR)
    const { err } = await met(BROKEN, async () => {
      expect(buildProgramOracle(toolchain, { modules, repository: REPO }, join(root, "oracle"))).toHaveProperty("unavailable")
      return 0
    })
    expect(err).toEqual([said(BROKEN)])
  })

  it.each([
    ["gen-corpus-lean.mjs", "buildCorpus", EQ],
    ["check-corpus-sourcemaps.mjs", "checkCorpusSourceMaps", EQ],
    ["gen-loop-examples.mjs", "buildEmittedLoops", "v:packages/translate/test/fixtures/loops/input.ts#sumBelow"],
  ])("%s takes no text of a program with one", { timeout: 60_000 }, async (script, build, id) => {
    const run = (await import(pathToFileURL(join(REPO, "scripts", script)).href))[build] as () => unknown
    await met(id, async () => {
      await expect((async () => run())()).rejects.toThrow(`TSL-E599 ${id}: a defect of ts-lean, not of the program: planted`)
      return 0
    })
  })

  it("the census of the libraries ends for one, and counts nothing translated only where the project is refused", async () => {
    const { translationsOf } = (await import(pathToFileURL(join(REPO, "scripts/tsl-census-generality.mjs")).href)) as { translationsOf: (name: string, dir: string) => readonly { readonly id: string; readonly status: string }[] }
    const count = (dir: string) => (): Promise<number> => Promise.resolve(translationsOf("lib", dir).filter((d) => d.status === "emitted").length)
    await expect(met(BROKEN, count(TSIR))).rejects.toThrow(`TSL-E599 ${BROKEN}: a defect of ts-lean, not of the program: planted`)
    expect(await met(NONE, count(TSIR))).toEqual({ code: 3, out: [], err: [] })
    await expect(met(NONE, count(join(root, "nothing-here")))).rejects.toThrow("ENOENT")
    expect(await met(NONE, count(REFUSED_TSIR))).toEqual({ code: 0, out: [expect.stringMatching(/^ {2}lib: translation failed: Lean layout refused: /)], err: [] })
  })

  describe.each([
    ["more declarations than one program may have", (ids: readonly string[]) => ids, (ids: readonly string[]) => `ts-lean internal error: more than ${MOST_DEFECTS} declarations met an error of ts-lean, the last ${ids[MOST_DEFECTS]}: a defect of ts-lean, not of the program: TypeError: planted`],
    ["no declaration", () => null, () => "ts-lean internal error: TypeError: planted"],
  ] as const)("an error in %s ends the translation: said once, and the command ends with 4", (_, where, says) => {
    const ids = Array.from({ length: MOST_DEFECTS + 1 }, (_, i) => `v:m.ts#f${String(i).padStart(2, "0")}`)
    const inCorpus = (): readonly string[] => readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.flatMap((m) => m.functions.map((f) => f.id as string)).filter((d) => d.startsWith("v:apps/"))

    it("translate", async () => {
      expect(await met(where(ids), () => runTranslate(["--tsir", join(root, "many/tsir"), "--out", join(root, "many-lean"), "--namespace", "TsLeanProject"]))).toEqual({ code: 4, err: [says(ids)], out: [] })
      expect(written(join(root, "many-lean"))).toBe(false)
    })

    it("verify, whose report does not lay it on the TSIR", { timeout: 60_000 }, async () => {
      for (const more of [[], ["--gate"]]) {
        const report = join(root, "ended.json")
        const run = (): Promise<number> => runVerify([...more, "--root", REPO, "--project", MANY, "--workspace", join(root, "many-ws"), "--report", report], { toolchain: () => toolchain })
        expect(await met(where(ids), run)).toMatchObject({ code: 4, err: [says(ids)] })
        expect(JSON.parse(readFileSync(report, "utf8"))).toMatchObject({ verdict: "fail", steps: [{ step: "extract", status: "pass" }, { step: "translate", status: "fail", detail: says(ids) }, { status: "skipped" }, { status: "skipped" }, { status: "skipped" }] })
      }
    })

    it("verify of the corpus", async () => {
      const target = corpusTarget(REPO, { lakeRoot: REPO, proofs: "TsLeanProofs" })
      let step: ReturnType<typeof target.translate> | undefined
      await met(where(inCorpus()), async () => ((step = target.translate(null, new Map())), 0))
      expect(step).toMatchObject({ status: "fail", detail: expect.stringMatching(/^ts-lean internal error: .*TypeError: planted$/) })
    })

    it("drt", async () => {
      const { code, out, err } = await met(where(inCorpus()), () => runDrtCommand(["--root", REPO, "--no-build", "--out", join(root, "drt"), "--only", "v:none"]))
      expect({ code, out, err }).toEqual({ code: 4, out: [], err: [expect.stringMatching(/^ts-lean internal error: .*TypeError: planted$/)] })
    })

    it("analyze, whose analysis goes on: the line about it is on standard error, and the report has it", { timeout: 120_000 }, async () => {
      const report = join(root, "analyzed.json")
      const ran = await met(where(ids), () => runAnalyzeCommand(["--root", REPO, "--project", MANY, "--out", report, "--lean-replay", "off"]))
      const what = says(ids).replace("ts-lean internal error: ", "")
      expect(ran).toMatchObject({ code: 4, err: [expect.stringContaining(`analyze: INTERNAL ERROR OF TS-LEAN: the translator stopped on this program: ${what}. This is a fault of ts-lean`)] })
      expect(ran.out.join("\n")).not.toMatch(/internal error/i)
      expect(JSON.parse(readFileSync(report, "utf8")).summary.translatorFailure).toEqual({ message: what, functions: expect.arrayContaining(["m.ts f00"]) })
    })

    it("the oracle of a program has it for its reason, and the command says it", async () => {
      const { modules } = readTsirGoldens(join(root, "many/tsir"))
      for (const ask of [processProgramOracle, processProgramOracleAsync]) {
        const run = async (): Promise<number> => {
          expect(await ask({ modules, repository: REPO }, join(root, "many-oracle"))).toEqual({ unavailable: `oracle unavailable: ${says(ids)}` })
          return 0
        }
        // `drt` and the others say what they know of; the wrapper of every command says the rest.
        expect(await met(where(ids), () => runAnalyzeCommand([], (async () => (await run(), Promise.reject(new Error("no report")))) as unknown as typeof runAnalyze))).toEqual({ code: 4, out: [], err: ["no report", says(ids)] })
      }
    })
  })

  it("an error that is none of the translator's leaves the command as it came", async () => {
    await expect(met(NONE, failingOnDefects(async () => { throw new Error("no memory") }))).rejects.toThrow("no memory")
  })

  it("analyze of a program that the translator refuses as a whole says so and ends with 0: no error of ts-lean", { timeout: 60_000 }, async () => {
    const { code, out, err } = await met(NONE, () => runAnalyzeCommand(["--root", REPO, "--project", REFUSED, "--out", join(root, "whole.json"), "--lean-replay", "off"]))
    expect({ code, err }).toEqual({ code: 0, err: [] })
    expect(out.join("\n")).toMatch(/^analyze: THE TRANSLATOR REFUSED THE WHOLE PROGRAM, .*: a-b\.ts one, a_b\.ts one\./m)
    expect(JSON.parse(readFileSync(join(root, "whole.json"), "utf8")).summary).not.toHaveProperty("translatorFailure")
  })

  it("analyze --bench ends with 4 for an error in the translation of its own functions", { timeout: 60_000 }, async () => {
    const report = join(root, "bench.json")
    expect(await met(null, () => runAnalyzeCommand(["--bench", "--root", REPO, "--project", TSCONFIG, "--out", report, "--lean-replay", "off"]))).toMatchObject({ code: 4, err: [expect.stringMatching(/^analyze: INTERNAL ERROR OF TS-LEAN: .*: TypeError: planted\. /)] })
  })

  it("analyze ends with 4, the defect said once though two translations have it", async () => {
    const { modules } = readTsirGoldens(TSIR)
    const analyze = (async () => {
      for (const again of [0, 1]) {
        const { stop } = plant(new Map([[BROKEN, { at: "named", error: () => new Error("planted") }]]))
        try {
          expect(corpusFunctions(modules, project).functions.find((f) => f.key === BROKEN)?.refused, String(again)).toMatch(/TSL-E599/)
        } finally {
          stop()
        }
      }
      throw new Error("no report")
    }) as unknown as typeof runAnalyze
    expect(await met(NONE, () => runAnalyzeCommand([], analyze))).toMatchObject({ code: 4, err: [said(BROKEN), "no report"] })
  })
})
