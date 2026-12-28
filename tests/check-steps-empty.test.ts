import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { scanOf } from "../scripts/check-assumptions.mjs"

/** T-P6-557: a checker that finds nothing to look at is red, and one planted fault makes it red. */
const REPO = path.resolve(import.meta.dirname, "..")
let base: string
let count = 0
beforeAll(() => { base = mkdtempSync(path.join(tmpdir(), "tsl-empty-")) })
afterAll(() => rmSync(base, { recursive: true, force: true }))

const tree = (files: Readonly<Record<string, string>>): string => {
  const root = path.join(base, String(count++))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
    writeFileSync(path.join(root, name), text)
  }
  return root
}
const check = (cwd: string, script: string, ...args: string[]): { readonly status: number | null; readonly text: string } => {
  const run = spawnSync(process.execPath, [path.join(REPO, "scripts", script), ...args], { cwd, encoding: "utf8", env: { ...process.env, NODE_NO_WARNINGS: "1" } })
  return { status: run.status, text: `${run.stdout}${run.stderr}` }
}

describe("check-determinism.mjs", () => {
  /** A front end that writes what `write` says. */
  const front = (write: string): string => tree({
    "packages/front/src/lower/module.ts": "export const extractProgram = async () => ({ program: null })\n",
    "packages/front/src/write.ts": `import { writeFileSync } from "node:fs"\nexport function writeProgram(_program: unknown, out: string): void { ${write} }\n`,
  })
  it("--tsir: red when nothing was written, and when the two runs differ", () => {
    expect(check(front(""), "check-determinism.mjs", "--tsir")).toEqual({ status: 4, text: expect.stringContaining("nothing was compared") })
    expect(check(front("writeFileSync(`${out}/a`, String(process.pid))"), "check-determinism.mjs", "--tsir")).toEqual({ status: 1, text: expect.stringContaining("byte difference in a") })
    expect(check(front("writeFileSync(`${out}/a`, \"same\")"), "check-determinism.mjs", "--tsir")).toEqual({ status: 0, text: expect.stringContaining("1 files passed") })
  })

  it("red without a fixture, and when the old front end differs between two runs", () => {
    expect(check(tree({ "fixtures/apps/README.md": "" }), "check-determinism.mjs")).toEqual({ status: 4, text: expect.stringContaining("holds no program") })
    const cli = `import { writeFileSync } from "node:fs"\nwriteFileSync(process.argv.at(-1)!, String(process.pid))\n`
    expect(check(tree({ "fixtures/apps/a.ts": "", "src/cli.ts": cli }), "check-determinism.mjs")).toEqual({ status: 1, text: expect.stringContaining("first differing byte offset") })
  })
})

describe("check-assumptions.mjs", () => {
  const project = (source: string): string => {
    const root = tree({
      "fixtures/tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", types: [], allowImportingTsExtensions: true }, include: ["apps/*.ts"] }),
      "fixtures/apps/a.ts": source,
      "package.json": '{ "type": "module" }',
    })
    symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"))
    return root
  }
  it("red when the scan finds no trust point in the whole corpus", () => {
    expect(check(project("export const one = (n: number): number => n\n"), "check-assumptions.mjs")).toEqual({ status: 1, text: expect.stringContaining("nothing was compared") })
    expect(check(project("export const one = (n: unknown): number => n as number\n"), "check-assumptions.mjs")).toEqual({ status: 0, text: expect.stringContaining("1 occurrences found by the scan") })
  })

  it("a module that is not among the sources stops it, where it counted as one without a trust point", () => {
    expect(() => scanOf(new Map(), "/fixtures")("apps/a.ts")).toThrow("apps/a.ts is in the TSIR and not among the sources")
  })
})

describe("the checkers that read paths of the repository", () => {
  it("check-translate-imports.mjs: red on an empty tree and without the entry it guards", () => {
    const used = { "packages/cli/src/a.ts": 'import "@ts-lean/translate"\n' }
    expect(check(base, "check-translate-imports.mjs", "--root", tree({ "README.md": "" }))).toEqual({ status: 1, text: expect.stringContaining("no source file to look at") })
    expect(check(base, "check-translate-imports.mjs", "--root", tree(used))).toEqual({ status: 1, text: expect.stringContaining("packages/translate/src/index.ts is not there") })
    expect(check(base, "check-translate-imports.mjs", "--root", tree({ ...used, "packages/translate/src/index.ts": "" }))).toEqual({ status: 0, text: expect.stringContaining("ok (1 source files") })
  })

  it("check-front-hygiene.mjs: red without a source of the front end, without the adapter, and on a planted violation", () => {
    const adapter = { "packages/front/src/tsapi.ts": "" }
    expect(check(tree({ "packages/front/src/README.md": "" }), "check-front-hygiene.mjs")).toEqual({ status: 1, text: expect.stringContaining("holds no source file") })
    expect(check(tree({ "packages/front/src/a.ts": "" }), "check-front-hygiene.mjs")).toEqual({ status: 1, text: expect.stringContaining("tsapi.ts is not there") })
    expect(check(tree({ ...adapter, "packages/front/src/a.ts": "node.children[0]" }), "check-front-hygiene.mjs")).toEqual({ status: 1, text: expect.stringContaining("positional child access") })
    expect(check(tree(adapter), "check-front-hygiene.mjs")).toEqual({ status: 0, text: expect.stringContaining("ok (1 source files") })
  })

  it("check-corpus-sourcemaps.mjs: red when the goldens and the maps are both gone, and on a map without a golden", () => {
    const gone = { "fixtures/golden/tsir/manifest.json": JSON.stringify({ schemaVersion: "tsir/0", refused: [] }), "lean/TsLeanCorpus/Apps/README": "" }
    expect(check(tree(gone), "check-corpus-sourcemaps.mjs")).toEqual({ status: 1, text: expect.stringContaining("no source map was compared") })
    expect(check(tree({ ...gone, "lean/TsLeanCorpus/Apps/A.sourcemap.json": "{}" }), "check-corpus-sourcemaps.mjs")).toEqual({ status: 1, text: expect.stringContaining("orphan source map") })
  })

  it("gen-lean-grids.mjs --check: red on a grid that is stale, one without guards, and one whose generator is gone", () => {
    const area = (guards: string): Record<string, string> => ({ "scripts/grids/one.mjs": `export const generate = () => ({ title: "One", intro: [], guards: ${guards} })\n`, "lean/TsLean/Tests/README": "" })
    const root = tree(area('["#guard true"]'))
    expect(check(root, "gen-lean-grids.mjs", "--check")).toEqual({ status: 1, text: expect.stringContaining("GridOne.lean is out of date") })
    expect(check(root, "gen-lean-grids.mjs").status).toBe(0)
    expect(check(root, "gen-lean-grids.mjs", "--check").status).toBe(0)
    writeFileSync(path.join(root, "lean/TsLean/Tests/GridGone.lean"), "")
    expect(check(root, "gen-lean-grids.mjs", "--check")).toEqual({ status: 1, text: expect.stringContaining("GridGone.lean has no generator") })
    expect(check(tree(area("[]")), "gen-lean-grids.mjs", "--check")).toEqual({ status: 1, text: expect.stringContaining("produced no guards") })
  })
})
