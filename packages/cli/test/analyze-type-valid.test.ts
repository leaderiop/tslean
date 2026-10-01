import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

// Regression for B2/C07.9/T-BUG-02: `analyze` used to bypass `extractTypeValid`
// (it extracted ill-typed projects and reported on them as if they were
// meaningful) and derived the project root with a `tsconfig.json`-only
// regex (a tsconfig named anything else left the tsconfig file itself as
// the "root").

const CLI = join(import.meta.dirname, "../src/main.ts")
const NODE = process.execPath
const REPO_ROOT = join(import.meta.dirname, "../../..")

function exists(path: string): boolean {
  try {
    return readdirSync(join(path, "..")).includes(path.split("/").pop()!)
  } catch {
    return false
  }
}

function runCli(args: string[], cwd: string): { code: number; stdout: string; stderr: string } {
  try {
    const stdout = execFileSync(NODE, ["--experimental-strip-types", CLI, ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    })
    return { code: 0, stdout, stderr: "" }
  } catch (error) {
    const e = error as { status?: number; stdout?: string; stderr?: string }
    return { code: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" }
  }
}

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-analyze-type-valid-"))
  tempDirs.push(dir)
  return dir
}

describe("analyze: extracts type-valid input only, and derives the root like every other command (B2, C07.9, T-BUG-02)", { timeout: 30000 }, () => {
  it("refuses an ill-typed project with exit 2, the TSL-E001 diagnostic located, nothing written", () => {
    const out = join(makeTempDir(), "a.json")
    const r = runCli(["analyze", "--project", "packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json", "--out", out], REPO_ROOT)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stdout).toMatch(/^index\.ts:2:\d+: TSL-E001 Ill-typed file: TS2322: /m)
    expect(r.stderr).toContain("project refused")
    expect(exists(out)).toBe(false)
    expect(exists(`${out.replace(/\.json$/, "")}.timings.json`)).toBe(false)
  })

  it("agrees with extract on the same ill-typed fixture", () => {
    const outDir = join(makeTempDir(), "x")
    const r = runCli(["extract", "--project", "packages/cli/test/fixtures/analyze-ill-typed/tsconfig.json", "--out", outDir], REPO_ROOT)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stdout).toMatch(/^index\.ts:2:\d+: TSL-E001 Ill-typed file: TS2322: /m)
  })

  it("analyzes a project whose tsconfig is not named tsconfig.json, deriving the root from its directory", () => {
    const out = join(makeTempDir(), "b.json")
    const r = runCli(["analyze", "--project", "packages/cli/test/fixtures/analyze-tsconfig-name/tsconfig.src.json", "--out", out], REPO_ROOT)
    expect(r.code, r.stdout + r.stderr).toBe(0)
    const report = JSON.parse(readFileSync(out, "utf8")) as { source: string; functions: ReadonlyArray<{ fn: string }> }
    expect(report.source).toMatch(/tsconfig\.src\.json$/)
    expect(report.functions.some((f) => f.fn === "twicex")).toBe(true)
  })

  it("refuses a project without strict with exit 2 and TSL-E002 located at the tsconfig", () => {
    const dir = makeTempDir()
    const compilerOptions = { target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true }
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["./**/*.ts"] }))
    writeFileSync(join(dir, "index.ts"), "export function f(n: number): number {\n  return n\n}\n")
    const out = join(dir, "out", "c.json")
    const r = runCli(["analyze", "--project", "tsconfig.json", "--out", out], dir)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stdout).toMatch(/^tsconfig\.json:1:1: TSL-E002 Required compiler option missing: strict/m)
    expect(exists(out)).toBe(false)
  })
})
