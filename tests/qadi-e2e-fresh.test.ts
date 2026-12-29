// T-P6-584: check-step 88-qadi-e2e-fresh, and when Lean need not be asked again. The spawn is injected: no census runs here.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { CENSUS_ARGV, run, title } from "../scripts/check-steps/88-qadi-e2e-fresh.mjs"
import { measureE2e, sameForLean } from "../scripts/tsl-census-e2e.mjs"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const scratch = mkdtempSync(join(tmpdir(), "qadi-e2e-fresh-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

describe("check-step 88 (the published number of qadi)", () => {
  const recording = (status: number | null, error?: Error) => {
    const calls: { command: string; args: string[]; options: { cwd?: unknown; env?: Record<string, string> } }[] = []
    const spawn = (command: string, args: string[], options = {}) => {
      calls.push({ command, args: [...args], options })
      return error === undefined ? { status } : { status, error }
    }
    return { calls, spawn }
  }

  it("runs the generator with --check once, from the root of the repository, and never on what QADI_SRC or QADI_PIN names", () => {
    expect(title).toContain("the published number of qadi")
    expect(CENSUS_ARGV).toEqual(["--experimental-strip-types", "scripts/tsl-census.mjs", "--translate", "--check"])
    const r = recording(0)
    expect(run({ spawn: r.spawn, env: { QADI_SRC: "/elsewhere", QADI_PIN: "/other.json", QADI_ROOT: "/qadi" } })).toBe(0)
    expect(r.calls).toMatchObject([{ command: process.execPath, args: [...CENSUS_ARGV], options: { cwd: REPO, env: { QADI_ROOT: "/qadi" } } }])
    expect(Object.keys(r.calls[0]!.options.env!)).toEqual(["QADI_ROOT"])
  })

  it("is red with the generator, when a signal ends it and when it cannot start", () => {
    expect(run({ spawn: recording(1).spawn })).toBe(1)
    expect(run({ spawn: recording(null).spawn })).toBe(1)
    expect(() => run({ spawn: recording(null, new Error("no node")).spawn })).toThrow("no node")
  })
})

describe("what the answer of Lean depends on", () => {
  const manifest = {
    goldenVersion: "tsir-goldens/1", schemaVersion: "", source: "tsconfig.json", scope: ".", modules: [], refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [],
  }
  const digest = (extracted: unknown, header = {}) => sameForLean({ extracted, header }).values

  it("the extraction and the translation count by value, what is in a Map too", () => {
    const one = { outcomes: [{ decl: "v:a.ts#f" }], translation: { declarations: new Map([["v:a.ts#f", { codes: [] }]]) } }
    expect(digest(structuredClone(one))).toEqual(digest(one))
    expect(digest({ ...one, outcomes: [] })).not.toEqual(digest(one))
    expect(digest({ ...one, translation: { declarations: new Map([["v:a.ts#f", { codes: ["TSL-E502"] }]]) } })).not.toEqual(digest(one))
    expect(digest(one, { sha: "1" })).not.toEqual(digest(one))
  })

  it("the verifier, the library and the toolchain count whole; front and translate do not", () => {
    const { files, tools } = sameForLean({ extracted: {}, header: {} })
    for (const file of ["packages/cli/src", "packages/tsir/src", "packages/drt/src", "packages/smt/src", "lean/TsLean", "lean-toolchain", "scripts/tsl-census-e2e.mjs"]) expect(files).toContain(file)
    expect(tools).toEqual(["lean"])
    expect(files.filter((file: string) => /packages\/(?:\*|front|translate)\/src/.test(file))).toEqual([])
  })

  /** The CLI: `extract` writes an empty program, `verify` ends with exit 4; `asked` has the commands. */
  const cli = (golden: object) => {
    const asked: string[] = []
    return {
      asked,
      runCli: (args: readonly string[]) => {
        asked.push(args[0]!)
        if (args[0] !== "extract") return { status: 4, stdout: "", stderr: "stopped here" }
        const out = args[args.indexOf("--out") + 1]!
        mkdirSync(out, { recursive: true })
        writeFileSync(join(out, "manifest.json"), JSON.stringify(golden))
        return { status: 0, stdout: `${JSON.stringify({ outcomes: [] })}\nextract: 0 declarations`, stderr: "" }
      },
    }
  }
  const measure = (name: string, runCli: unknown, known: unknown) =>
    measureE2e({ tsconfig: "/none/tsconfig.json", cacheDir: join(scratch, name), namespace: "R", header: {}, runCli, known } as never)

  it("verify runs unless the answer is known, and always when what was extracted cannot be translated", async () => {
    const { SCHEMA_VERSION } = await import("../packages/tsir/src/index.ts")
    const good = { ...manifest, schemaVersion: SCHEMA_VERSION }
    const yes = cli(good)
    expect(await measure("yes", yes.runCli, () => true)).toMatchObject({ census: null, problems: [], known: true })
    expect(yes.asked).toEqual(["extract"])
    const no = cli(good)
    expect((await measure("no", no.runCli, () => false)).problems).toEqual(["verify met an error of ts-lean (exit 4): stopped here"])
    expect(no.asked).toEqual(["extract", "verify"])
    const damaged = cli({})
    let wasAsked = false
    expect((await measure("damaged", damaged.runCli, () => (wasAsked = true))).problems).toHaveLength(1)
    expect([damaged.asked, wasAsked]).toEqual([["extract", "verify"], false])
  })
})
