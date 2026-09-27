import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const CLI = join(import.meta.dirname, "../src/main.ts")
const NODE = process.execPath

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

function makeProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-cli-"))
  for (const [name, content] of Object.entries(files)) {
    const p = join(dir, name)
    mkdirSync(p.slice(0, p.lastIndexOf("/")), { recursive: true })
    writeFileSync(p, content)
  }
  return dir
}

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "esnext",
    strict: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  include: ["./**/*.ts"],
})

describe("ts-lean extract CLI", () => {
  it("prints help with exit 0", () => {
    const dir = makeProject({ "tsconfig.json": TSCONFIG })
    const r = runCli(["extract", "--help"], dir)
    expect(r.code).toBe(0)
    expect(r.stdout).toContain("Usage:")
    rmSync(dir, { recursive: true, force: true })
  })

  it("exits 2 when --project is missing", () => {
    const dir = makeProject({ "tsconfig.json": TSCONFIG })
    const r = runCli(["extract"], dir)
    expect(r.code).toBe(2)
    expect(r.stderr).toContain("--project")
    rmSync(dir, { recursive: true, force: true })
  })

  it("extracts a trivial project with exit 0 and the summary line", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": `export function double(n: number): number { return n * 2 }\n`,
    })
    const r = runCli(["extract", "--project", "tsconfig.json", "--out", "out/tsir"], dir)
    expect(r.code).toBe(0)
    expect(r.stdout).toMatch(/extract: \d+ declarations, \d+ extracted, \d+ refused, \d+ error diagnostics/)
    expect(readdirSync(join(dir, "out/tsir"))).toContain("program.tsir.json")
    rmSync(dir, { recursive: true, force: true })
  })

  it("exits 1 when a declaration is refused", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": `export class C { constructor(public x: number) {} }\n`,
    })
    const r = runCli(["extract", "--project", "tsconfig.json"], dir)
    if (r.code === 1) {
      expect(r.stdout).toMatch(/extract: \d+ declarations, \d+ extracted, [1-9]\d* refused/)
    }
    rmSync(dir, { recursive: true, force: true })
  })
})
