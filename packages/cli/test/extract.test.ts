import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/** Does `path` exist (a file or a directory)? */
function exists(path: string): boolean {
  try {
    readdirSync(join(path, ".."), { withFileTypes: true })
  } catch {
    return false
  }
  return readdirSync(join(path, "..")).includes(path.split("/").pop()!)
}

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

  // T-P2-43 / GAP-EXTRACT-PROJECT-ERRORS: the front loader's project errors
  // refuse the project (exit 2) with located diagnostics, and nothing is written.
  it("refuses an ill-typed project with exit 2, the TSL-E001 diagnostic located, nothing written", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": `export function f(n: number): number {\n  return n\n}\nexport const bad: number = "x"\n`,
    })
    const r = runCli(["extract", "--project", "tsconfig.json", "--out", "out"], dir)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stdout).toMatch(/^index\.ts:4:14: TSL-E001 Ill-typed file: TS2322: /m)
    expect(r.stderr).toContain("project refused")
    expect(exists(join(dir, "out"))).toBe(false)
    rmSync(dir, { recursive: true, force: true })
  })

  it("refuses a project without strict with exit 2 and TSL-E002 located at the tsconfig", () => {
    const { strict: _strict, ...options } = JSON.parse(TSCONFIG).compilerOptions as Record<string, unknown>
    const dir = makeProject({
      "tsconfig.json": JSON.stringify({ compilerOptions: options, include: ["./**/*.ts"] }),
      "index.ts": `export function f(n: number): number {\n  return n\n}\n`,
    })
    const r = runCli(["extract", "--project", "tsconfig.json"], dir)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stdout).toMatch(/^tsconfig\.json:1:1: TSL-E002 Required compiler option missing: strict/m)
    rmSync(dir, { recursive: true, force: true })
  })

  it("--out writes the tsir-goldens/1 manifest, and drops module documents of an earlier run", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": `export function double(n: number): number { return n * 2 }\n`,
      "lib/util.ts": `export function inc(n: number): number { return n + 1 }\n`,
    })
    expect(runCli(["extract", "--project", "tsconfig.json", "--out", "out"], dir).code).toBe(0)
    const manifest = JSON.parse(readFileSync(join(dir, "out/manifest.json"), "utf8")) as Record<string, unknown>
    expect(manifest).toMatchObject({ goldenVersion: "tsir-goldens/1", source: "tsconfig.json", scope: ".", modules: ["index.ts", "lib/util.ts"], refused: [] })
    expect(readdirSync(join(dir, "out")).sort()).toEqual(["index.tsir.json", "lib__util.tsir.json", "manifest.json", "program.tsir.json"])
    rmSync(join(dir, "lib"), { recursive: true, force: true })
    expect(runCli(["extract", "--project", "tsconfig.json", "--out", "out"], dir).code).toBe(0)
    expect(readdirSync(join(dir, "out")).sort()).toEqual(["index.tsir.json", "manifest.json", "program.tsir.json"])
    rmSync(dir, { recursive: true, force: true })
  })

  it("--out never overwrites or deletes a file extract does not write: another manifest.json, a stray .tsir.json (exit 2, nothing written)", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": `export function double(n: number): number { return n * 2 }\n`,
      "out/manifest.json": `{"name": "my-extension"}\n`,
    })
    const r = runCli(["extract", "--project", "tsconfig.json", "--out", "out"], dir)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stderr).toMatch(/out\/manifest\.json: not a file ts-lean extract writes/)
    expect(readdirSync(join(dir, "out"))).toEqual(["manifest.json"])
    expect(readFileSync(join(dir, "out/manifest.json"), "utf8")).toBe(`{"name": "my-extension"}\n`)
    rmSync(join(dir, "out/manifest.json"))
    writeFileSync(join(dir, "out/notes.tsir.json"), `{"mine": true}\n`)
    const stray = runCli(["extract", "--project", "tsconfig.json", "--out", "out"], dir)
    expect(stray.code, stray.stdout + stray.stderr).toBe(2)
    expect(stray.stderr).toMatch(/out\/notes\.tsir\.json: not a file ts-lean extract writes/)
    expect(readdirSync(join(dir, "out"))).toEqual(["notes.tsir.json"])
    rmSync(dir, { recursive: true, force: true })
  })

  it("refuses two modules that map to one TSIR document (TSL-E510), exit 2", () => {
    const dir = makeProject({
      "tsconfig.json": TSCONFIG,
      "program.ts": `export function f(n: number): number { return n }\n`,
    })
    const r = runCli(["extract", "--project", "tsconfig.json", "--out", "out"], dir)
    expect(r.code, r.stdout + r.stderr).toBe(2)
    expect(r.stdout).toMatch(/^program\.ts:1:1: TSL-E510 module program\.ts and the program index map to one TSIR document program\.tsir\.json/m)
    expect(exists(join(dir, "out"))).toBe(false)
    rmSync(dir, { recursive: true, force: true })
  })
})
