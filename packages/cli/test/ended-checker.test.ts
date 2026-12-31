import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { lastThatMatters, withCheckerEnded } from "../../front/test/support/ended-checker.ts"
import { run as runAnalyzeCommand } from "../src/commands/analyze.ts"
import { runExtract } from "../src/commands/extract.ts"
import { runVerify } from "../src/commands/verify.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { REPO } from "./support/verify-run.ts"

// T-P6-578: a command whose TypeScript process was ended from outside has no result, and does not blame the project.

const LINE = "error: no result: the TypeScript process was ended from outside, ran out of memory, or crashed; run it again. If it says so again, TypeScript itself fails on this project"

let root: string
let config: string
let out: string
/** Of each process that a run starts (the annotations have the second), the number of the last question that matters. */
let last: readonly number[]

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "tsl-ended-cli-"))
  mkdirSync(join(root, "p"))
  config = join(root, "p", "tsconfig.json")
  out = join(root, "out")
  writeFileSync(config, JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: ["index.ts"] }))
  writeFileSync(join(root, "p", "index.ts"), "//@ ensures __result >= 0\nexport const total = (xs: readonly number[]): number => xs.length\n")
  last = (await withCheckerEnded(async () => void (await said(() => runExtract(["--project", config, "--out", join(root, "whole")]))))).map(lastThatMatters)
  expect(last).toHaveLength(2)
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** The exit code of `run`, and what it says on standard error. */
async function said(run: () => Promise<number>): Promise<{ readonly code: number; readonly err: readonly string[]; readonly out: readonly string[] }> {
  const lines = { log: [] as string[], error: [] as string[] }
  const spies = (["log", "error"] as const).map((name) => vi.spyOn(console, name).mockImplementation((line?: unknown) => void lines[name].push(String(line))))
  try {
    return { code: await run(), err: lines.error, out: lines.log }
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
}

const toolchain: LeanToolchain = { id: "recorded:none", build: () => ({ exit: 1, diagnostics: [], lines: [] }), elaborate: () => ({ exit: 1, diagnostics: [], lines: [] }), inspect: () => ({ exit: 1, diagnostics: [], lines: [], report: null }), version: () => "" }

describe("a command whose TypeScript process was ended", () => {
  const commands: readonly (readonly [string, () => Promise<number>])[] = [
    ["extract", () => runExtract(["--project", config, "--out", out])],
    ["extract --json", () => runExtract(["--project", config, "--out", out, "--json"])],
    ["verify", () => runVerify(["--root", REPO, "--project", config, "--workspace", join(out, "ws"), "--report", join(out, "report.json")], { toolchain: () => toolchain })],
    ["verify --gate", () => runVerify(["--gate", "--root", REPO, "--project", config, "--workspace", join(out, "ws"), "--report", join(out, "report.json"), "--digest", join(out, "digest.json")], { toolchain: () => toolchain })],
    ["analyze", () => runAnalyzeCommand(["--root", REPO, "--project", config, "--out", join(out, "analyze.json"), "--lean-replay", "off"])],
  ]
  it.each(commands)("%s says so, ends with 5 and writes nothing", async (_name, run) => {
    for (const [which, at] of last.flatMap((number, which) => [[which, number], [which, 2]] as const)) {
      rmSync(out, { recursive: true, force: true })
      mkdirSync(out)
      let result: Awaited<ReturnType<typeof said>> | undefined
      await withCheckerEnded(async () => void (result = await said(run)), "SIGTERM", at, which)
      expect(result).toEqual({ code: 5, err: [LINE], out: [] })
      expect(readdirSync(out)).toEqual([])
    }
  })

  it("verify of the corpus too: its sources are not told from the goldens by such a run", async () => {
    let result: Awaited<ReturnType<typeof said>> | undefined
    rmSync(out, { recursive: true, force: true })
    mkdirSync(out)
    await withCheckerEnded(async () => void (result = await said(() => runVerify(["--root", REPO, "--report", join(out, "report.json")], { toolchain: () => toolchain }))), "SIGTERM", 2)
    expect(result).toEqual({ code: 5, err: [LINE], out: [] })
    expect(readdirSync(out)).toEqual([])
  })

  it("a signal that this process got as well ends it with its own status, as before", () => {
    const url = (file: string): string => JSON.stringify(pathToFileURL(join(REPO, file)).href)
    const script = join(root, "both.mts")
    writeFileSync(
      script,
      `import { withCheckerEnded } from ${url("packages/front/test/support/ended-checker.ts")}
import { runVerify } from ${url("packages/cli/src/commands/verify.ts")}
const toolchain = { id: "recorded:none", build: () => ({ exit: 1, diagnostics: [], lines: [] }), version: () => "" }
await withCheckerEnded(async () => {
  process.exit(await runVerify(${JSON.stringify(["--root", REPO, "--project", config, "--workspace", join(root, "both-ws"), "--report", join(root, "both.json")])}, { toolchain: () => (process.kill(process.pid, "SIGINT"), toolchain) }))
}, "SIGINT", ${last[0]})
`,
    )
    // `runCommand` throws for a command that a signal ended, and names the signal and what the command wrote.
    let ended = "ended by itself"
    try {
      runCommand(process.execPath, ["--experimental-strip-types", script], { cwd: REPO, limitMs: 60_000 })
    } catch (error) {
      ended = (error as Error).message
    }
    expect(ended).toContain("was ended by SIGINT")
    expect(ended).not.toContain("no result")
    expect(readdirSync(root)).not.toContain("both.json")
  })
})

// T-P6-762: `@ts-nocheck` silences every error of a file. The commands refuse the project whole and claim nothing of it.
describe("a project with a file under `@ts-nocheck`", () => {
  const settings = (): string => {
    const directory = join(root, "nocheck")
    mkdirSync(directory, { recursive: true })
    writeFileSync(join(directory, "index.ts"), "// @ts-nocheck\nexport const upper = (n: number): string => (n as string).toUpperCase()\n")
    const path = join(directory, "tsconfig.json")
    writeFileSync(path, JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: ["index.ts"] }))
    return path
  }
  const asked = vi.fn(() => toolchain)
  const commands: readonly (readonly [string, () => Promise<number>])[] = [
    ["verify", () => runVerify(["--root", REPO, "--project", settings(), "--workspace", join(root, "nocheck-ws"), "--report", join(root, "nocheck-verify.json")], { toolchain: asked })],
    ["analyze", () => runAnalyzeCommand(["--root", REPO, "--project", settings(), "--out", join(root, "nocheck-analyze.json"), "--lean-replay", "off"])],
  ]
  it.each(commands)("%s refuses it with TSL-E008 and exit 2", async (_name, run) => {
    const { code, err, out: lines } = await said(run)
    expect(code).toBe(2)
    expect([...err, ...lines].join("\n")).toContain("TSL-E008")
    expect(readdirSync(root)).not.toContain("nocheck-analyze.json")
  })
})
