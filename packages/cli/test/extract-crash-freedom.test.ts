import { execFile } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { afterAll, describe, expect, it } from "vitest"
import { decodeGoldens } from "@ts-lean/tsir"

/** T-P6-28: `ts-lean extract` never ends in an uncaught exception on strict-clean TypeScript. Every committed
 * generality library (each `fixtures/generality/<lib>/tsconfig.ts-lean.json`, D-13 §3) and the two instance-id
 * regression fixtures go through the real CLI with `--out` and `--json`. The run passes when it exits normally:
 * 0 or 1 (declarations refused) with the JSON outcome report, the summary line and an output directory that
 * decodes as a whole (manifest and every module document), or 2 for a genuine project refusal (its `projectErrors`
 * report on stdout). An uncaught exception (a Node stack on stderr, nothing on stdout) fails, and so does an exit 2
 * without the project-refusal report, which is how the command reports any other error it catches. */

const REPO = join(import.meta.dirname, "../../..")
const CLI = join(import.meta.dirname, "../src/main.ts")
const run = promisify(execFile)

const GENERALITY = join(REPO, "fixtures/generality")
const libraries = readdirSync(GENERALITY, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(GENERALITY, entry.name, "tsconfig.ts-lean.json")))
  .map((entry) => entry.name)
  .sort()

const projects: readonly (readonly [string, string])[] = [
  ...libraries.map((lib) => [lib, join(GENERALITY, lib, "tsconfig.ts-lean.json")] as const),
  ["valita-instance-id", join(REPO, "packages/front/test/fixtures/valita-instance-id/tsconfig.json")],
  ["instance-id-schema", join(REPO, "packages/front/test/fixtures/instance-id-schema/tsconfig.json")],
]

const scratch = mkdtempSync(join(tmpdir(), "tsl-crash-freedom-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

async function extract(tsconfig: string, out: string): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await run(process.execPath, ["--experimental-strip-types", CLI, "extract", "--project", tsconfig, "--out", out, "--json"], {
      cwd: REPO,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    })
    return { code: 0, stdout, stderr }
  } catch (error) {
    const e = error as { code?: unknown; stdout?: string; stderr?: string }
    return { code: typeof e.code === "number" ? e.code : -1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }
  }
}

describe("ts-lean extract crash freedom (T-P6-28)", () => {
  it("the generality corpus is present (D-13: at least the zod tree)", () => {
    expect(libraries.some((lib) => lib.startsWith("zod@"))).toBe(true)
  })

  it.each(projects)("%s: extract exits normally with a decodable output", async (name, tsconfig) => {
    const out = join(scratch, name)
    const { code, stdout, stderr } = await extract(tsconfig, out)
    const context = `${name}: exit ${code}\n--- stderr ---\n${stderr.slice(0, 4000)}`
    expect(stderr, context).not.toMatch(/triggerUncaughtException|Uncaught|\n\s+at \S/)
    expect([0, 1, 2], context).toContain(code)
    if (code === 2) {
      const report = JSON.parse(stdout) as { projectErrors?: readonly unknown[] }
      expect(report.projectErrors?.length ?? 0, `${context}\nexit 2 without a project-refusal report`).toBeGreaterThan(0)
      return
    }
    const lines = stdout.trimEnd().split("\n")
    const summary = lines.pop() ?? ""
    expect(summary, context).toMatch(/^extract: \d+ declarations, \d+ extracted, \d+ refused, \d+ error diagnostics$/)
    const report = JSON.parse(lines.join("\n")) as { outcomes: readonly { decl: string; status: string; span?: unknown }[] }
    expect(report.outcomes.length, context).toBeGreaterThan(0)
    for (const outcome of report.outcomes) expect(outcome.span, `${name}: ${outcome.decl} is not located`).toBeDefined()
    expect(code, context).toBe(report.outcomes.some((o) => o.status === "refused") ? 1 : 0)
    const decoded = decodeGoldens({ list: () => readdirSync(out), read: (file) => readFileSync(join(out, file), "utf8") })
    expect(decoded.modules.length, context).toBeGreaterThan(0)
  })
})
