import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { scanOf } from "../scripts/check-assumptions.mjs"
import { staleText } from "../scripts/gen-loop-examples.mjs"
import { main } from "../scripts/lean-scenarios.mjs"
import { runCommand } from "./support/run-command.mjs"
import { sharedLean } from "./support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanCorpus")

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
  const run = runCommand(process.execPath, [path.join(REPO, "scripts", script), ...args], { cwd, env: { ...process.env, NODE_NO_WARNINGS: "1" } })
  return { status: run.code, text: `${run.stdout}${run.stderr}` }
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

describe("steps 53, 81 and 82 (T-P6-566)", () => {
  it("an emitted file that is empty, missing or another one is stale", () => {
    const file = "lean/TsLean/Examples/EmittedLoops.lean"
    expect([staleText("a", "a"), staleText("", "a"), staleText("b", "a"), staleText(null, "a")]).toEqual([[], [expect.stringContaining(`${file} differs`)], [expect.stringContaining(`${file} differs`)], [`missing ${file}`]])
  })

  it("check-lean-seam.mjs: red without a source file, and on a planted violation", () => {
    expect(check(base, "check-lean-seam.mjs", "--root", tree({ "README.md": "" }))).toEqual({ status: 1, text: expect.stringContaining("nothing was looked at") })
    expect(check(base, "check-lean-seam.mjs", "--root", tree({ "scripts/a.mjs": `spawnSync("${"la"}ke", [])\n` }))).toEqual({ status: 1, text: expect.stringContaining("scripts/a.mjs:1: L1") })
  })

  it("lean-scenarios.mjs --check: red without a recording, and with one that records no call", async () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const of = async (files: Readonly<Record<string, string>>): Promise<readonly [number, string]> => [await main(["--check"], tree(files)), said.mock.calls.splice(0).join("\n")]
      expect(await of({ "drivers.ts": "" })).toEqual([1, expect.stringContaining("holds no recording, so nothing was compared")])
      const name = "audit-source-token"
      const recording = JSON.parse(readFileSync(path.join(REPO, `packages/cli/test/fixtures/lean/${name}.scenario.json`), "utf8")) as { calls: unknown[] }
      expect(await of({ [`${name}.scenario.json`]: JSON.stringify({ ...recording, calls: [] }) })).toEqual([1, expect.stringContaining("it records no call, so nothing was compared")])
    } finally {
      said.mockRestore()
    }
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
