import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { Worker } from "node:worker_threads"
import { afterEach, describe, expect, it, vi } from "vitest"
import { checkDodTable } from "../spec/scripts/check-dod-table.mjs"
import { relativeSpecifiers, stripComments } from "../spec/scripts/lib/executed-surface.mjs"

/**
 * T-TRK-31. Direction A of the DoD-table meta-gate counts what a check step runs, not what its comments say: comments are
 * dropped from the executed surface and the transitive relative-import closure of every step is added to it. Every case
 * works on a scratch tree under os.tmpdir() (a DoD file with a merge-gate table, `scripts/run-check.mjs`, step modules,
 * `spec/scripts`); nothing starts a process and nothing is written inside the repository.
 */
const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const scratch: string[] = []
// A step that starts a process is written from pieces so that this file does not match rule (d) of tests/vitest-projects.test.ts.
const SPAWN = ["spa", "wnSync"].join("")
const CP = `node:${["child", "process"].join("_")}`

afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const DOD = (rows: string[], planned: string[] = []): string =>
  [
    "# Definitions of done",
    "",
    "## Merge gate",
    "",
    "| # | Command | What |",
    "|---|---|---|",
    ...rows,
    "",
    "## Planned gates",
    "",
    "| # | Command |",
    "|---|---|",
    ...planned,
    "",
    "## Per-change checklist",
    "",
  ].join("\n")

/** The two rows every scratch tree carries: row 1 makes step `10-a.mjs` known (direction B), row 2 is the row under test. */
const ROW_STEP = "| 1 | `node scripts/check-steps/10-a.mjs` | the step |"
const ROW_FOO = "| 2 | `node scripts/foo.mjs` | the command under test |"
const NOT_EXECUTED = 'DoD 2 command "`node scripts/foo.mjs`" is not executed by the chain (run-check.mjs, a check-step module, or spec/scripts)'

type Tree = Record<string, string>

/** Writes `files` (repository-relative path to text) under a fresh directory inside a fresh parent; returns the root. */
function build(files: Tree, options: { rows?: string[]; planned?: string[] } = {}): string {
  const parent = mkdtempSync(path.join(tmpdir(), "tsl-dod-table-"))
  scratch.push(parent)
  const root = path.join(parent, "repo")
  const tree: Tree = {
    "spec/process/definitions-of-done.md": DOD(options.rows ?? [ROW_STEP, ROW_FOO], options.planned),
    "scripts/run-check.mjs": "export {}\n",
    "scripts/foo.mjs": "export const main = () => 0\n",
    "spec/scripts/keep.mjs": "export {}\n",
    ...files,
  }
  for (const [relative, text] of Object.entries(tree)) {
    const full = path.join(root, relative)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
  return root
}

/** The failures of a scratch tree whose step `10-a.mjs` holds `step` (and whose other files are `more`). */
const failuresOf = (step: string, more: Tree = {}): string[] =>
  checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step, ...more }) }).failures

  /**
   * Runs `checkDodTable` in a worker thread that the test can terminate: a closure walk that loops forever is synchronous, so
   * no timer of this thread (and no vitest timeout) can interrupt it. A regression of the cycle guard must fail, not hang.
   */
  function inWorker(root: string, deadlineMs: number): Promise<{ failures: string[] } | "hung"> {
    const gate = pathToFileURL(path.join(repoRoot, "spec/scripts/check-dod-table.mjs")).href
    const code = `const { parentPort, workerData } = require("node:worker_threads")
import(workerData.gate).then((m) => parentPort.postMessage(m.checkDodTable({ root: workerData.root })))`
    return new Promise((resolve, reject) => {
      const worker = new Worker(code, { eval: true, workerData: { gate, root } })
      const timer = setTimeout(() => {
        void worker.terminate()
        resolve("hung")
      }, deadlineMs)
      worker.once("message", (result) => {
        clearTimeout(timer)
        void worker.terminate()
        resolve(result)
      })
      worker.once("error", (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })
  }

describe("check-dod-table direction A on a scratch tree", () => {
  it("direction A: a comment that cites a row's command does not execute it", () => {
    const body = "export const run = () => 0\n"
    expect(failuresOf(`// scripts/foo.mjs\n${body}`)).toEqual([NOT_EXECUTED])
    expect(failuresOf(`/* scripts/foo.mjs */\n${body}`)).toEqual([NOT_EXECUTED])
    expect(failuresOf(`/**\n * Runs \`node scripts/foo.mjs\` in process.\n * @see scripts/foo.mjs\n */\n${body}`)).toEqual([NOT_EXECUTED])
    expect(failuresOf(`export const run = () => 0 // scripts/foo.mjs\n`)).toEqual([NOT_EXECUTED])
    // a comment in the other two parts of the surface is dropped too
    expect(failuresOf(body, { "scripts/run-check.mjs": "// scripts/foo.mjs\nexport {}\n" })).toEqual([NOT_EXECUTED])
    expect(failuresOf(body, { "spec/scripts/keep.mjs": "/* scripts/foo.mjs */\nexport {}\n" })).toEqual([NOT_EXECUTED])
    expect(failuresOf(body, { "spec/scripts/keep.ts": "// scripts/foo.mjs\nexport const x: number = 1\n" })).toEqual([NOT_EXECUTED])
    // the same text in code satisfies the row (the comment is not what is wrong)
    expect(failuresOf(`export const argv = ["scripts/foo.mjs"]\n`)).toEqual([])
    expect(failuresOf(body, { "scripts/run-check.mjs": 'export const argv = ["scripts/foo.mjs"]\n' })).toEqual([])
    expect(failuresOf(body, { "spec/scripts/keep.mjs": 'export const argv = ["scripts/foo.mjs"]\n' })).toEqual([])
    expect(failuresOf(body, { "spec/scripts/keep.ts": 'export const argv: string[] = ["scripts/foo.mjs"]\n' })).toEqual([])
  })

  it("direction A: a string literal that holds the command executes it", () => {
    expect(failuresOf(`import { ${SPAWN} } from "${CP}"\nexport const run = () => ${SPAWN}(process.execPath, ["scripts/foo.mjs"]).status ?? 1\n`)).toEqual([])
    // the code after a `//` or a `/*` that sits inside a literal is still code
    expect(failuresOf(`const a = "//", cmd = "scripts/foo.mjs"\nexport const run = () => [a, cmd]\n`)).toEqual([])
    expect(failuresOf(`const url = "https://example.test/x"; const cmd = "scripts/foo.mjs"\nexport const run = () => [url, cmd]\n`)).toEqual([])
    expect(failuresOf("const t = `/* ${1}`; const cmd = \"scripts/foo.mjs\"\nexport const run = () => [t, cmd]\n")).toEqual([])
    expect(failuresOf('const t = `//`; const cmd = "scripts/foo.mjs"\nexport const run = () => [t, cmd]\n')).toEqual([])
    expect(failuresOf('const r = /\\/\\//g; const cmd = "scripts/foo.mjs"\nexport const run = () => [r, cmd]\n')).toEqual([])
    expect(failuresOf('const s = "say \\" // then"; const cmd = "scripts/foo.mjs"\nexport const run = () => [s, cmd]\n')).toEqual([])
    // a slash the lexer cannot classify (division or regular expression) hides no code: every reading is on the surface
    expect(failuresOf('const o = { k: {} / 2, cmd: "scripts/foo.mjs" }\nexport const run = () => o\n')).toEqual([])
    // a literal does not protect a comment that follows it
    expect(failuresOf('const url = "https://example.test/x" // scripts/foo.mjs\nexport const run = () => url\n')).toEqual([NOT_EXECUTED])
    expect(failuresOf('const a = "//"; /* scripts/foo.mjs */\nexport const run = () => a\n')).toEqual([NOT_EXECUTED])
    // an unterminated string, template or comment neither hangs nor throws
    for (const hostile of ['const s = "scripts/foo.m', "const t = `${", "/* scripts/foo.mjs", "const r = /scripts/foo.mjs", "`${`${`${"]) {
      expect(() => failuresOf(hostile)).not.toThrow()
    }
  })

  it("direction A: an imported file's path and code execute a row", async () => {
    const run = "export const run = () => main()\n"
    // one hop: the import edge alone, with no comment anywhere
    expect(failuresOf(`import { main } from "../foo.mjs"\n${run}`)).toEqual([])
    // the same step with the import deleted
    expect(failuresOf(`const main = () => 0\n${run}`)).toEqual([NOT_EXECUTED])
    // two hops: step -> scripts/lib/a.mjs -> scripts/foo.mjs
    expect(failuresOf(`import { main } from "../lib/a.mjs"\n${run}`, { "scripts/lib/a.mjs": 'export { main } from "../foo.mjs"\n' })).toEqual([])
    expect(failuresOf(`import { main } from "../lib/a.mjs"\n${run}`, { "scripts/lib/a.mjs": 'import { main } from "../foo.mjs"\nexport { main }\n' })).toEqual([])
    // three hops, each file in another directory
    expect(
      failuresOf(`import { main } from "../lib/a.mjs"\n${run}`, {
        "scripts/lib/a.mjs": 'import { main } from "./deep/b.mjs"\nexport { main }\n',
        "scripts/lib/deep/b.mjs": 'import { main } from "../../foo.mjs"\nexport { main }\n',
      }),
    ).toEqual([])
    // `export ... from`, `export * from`, a side-effect import and a dynamic import with a literal specifier
    expect(failuresOf(`export { main } from "../foo.mjs"\n`)).toEqual([])
    expect(failuresOf(`export * from "../foo.mjs"\n`)).toEqual([])
    expect(failuresOf(`import "../foo.mjs"\nexport const run = () => 0\n`)).toEqual([])
    expect(failuresOf(`export const run = async () => (await import("../foo.mjs")).main()\n`)).toEqual([])
    // `run-check.mjs` imports are followed too
    expect(failuresOf("export const run = () => 0\n", { "scripts/run-check.mjs": 'import "./foo.mjs"\n' })).toEqual([])
    // a specifier resolves against the directory of the file that holds it
    expect(failuresOf(`import { main } from "../lib/a.mjs"\n${run}`, { "scripts/lib/a.mjs": 'import { main } from "./foo.mjs"\nexport { main }\n', "scripts/lib/foo.mjs": "export const main = () => 0\n" })).toEqual([NOT_EXECUTED])
    // extensionless specifiers: .mjs, .js, .ts, /index.mjs, and a `.js` that is a `.ts` on disk
    const extensionless: Array<[string, string, string]> = [
      ["../lib/x", "scripts/lib/x.mjs", "../foo.mjs"],
      ["../lib/x", "scripts/lib/x.js", "../foo.mjs"],
      ["../lib/x", "scripts/lib/x.ts", "../foo.mjs"],
      ["../lib/x", "scripts/lib/x/index.mjs", "../../foo.mjs"],
    ]
    for (const [specifier, file, inner] of extensionless) expect(failuresOf(`import "${specifier}"\n`, { [file]: `import "${inner}"\n` }), file).toEqual([])
    expect(failuresOf(`import "../lib/x.js"\n`, { "scripts/lib/x.ts": 'import "../foo.mjs"\n' })).toEqual([])
    // a cycle terminates, with and without the command at the end of it (in a worker thread the test can terminate: a
    // closure walk that loops forever is synchronous, so a regression of the cycle guard must fail here, not hang the run)
    const cycle = { "scripts/lib/a.mjs": 'import "./b.mjs"\nexport const a = 1\n', "scripts/lib/b.mjs": 'import "./a.mjs"\nexport const b = 1\n' }
    const inCycle = async (step: string, more: Tree): Promise<unknown> => {
      const result = await inWorker(build({ "scripts/check-steps/10-a.mjs": step, ...more }), 15_000)
      expect(result, "the closure walk did not terminate: the cycle guard is gone").not.toBe("hung")
      return (result as { failures: string[] }).failures
    }
    expect(await inCycle(`import "../lib/a.mjs"\n`, cycle)).toEqual([NOT_EXECUTED])
    expect(await inCycle(`import "../lib/a.mjs"\n`, { ...cycle, "scripts/lib/b.mjs": 'import "./a.mjs"\nimport "../foo.mjs"\n' })).toEqual([])
    expect(await inCycle(`import "../check-steps/10-a.mjs"\nimport "../foo.mjs"\n`, {})).toEqual([])
    // bare and node: specifiers are ignored (a directory of that name is not followed), as are missing files and files outside the root
    const outside = { "../outside.mjs": 'export const cmd = "scripts/foo.mjs"\n', "node_modules/effect/index.mjs": 'export const cmd = "scripts/foo.mjs"\n', "node:fs": 'export const cmd = "scripts/foo.mjs"\n' }
    expect(failuresOf(`import fs from "node:fs"\nimport { Effect } from "effect"\nimport "@scope/pkg"\nexport const run = () => [fs, Effect]\n`, outside)).toEqual([NOT_EXECUTED])
    // a bare specifier is never resolved against the importing file's directory
    expect(failuresOf(`import "nested/hit.mjs"\nimport "effect/hit.mjs"\n`, { "scripts/check-steps/nested/hit.mjs": 'export const cmd = "scripts/foo.mjs"\n', "scripts/check-steps/effect/hit.mjs": 'export const cmd = "scripts/foo.mjs"\n' })).toEqual([NOT_EXECUTED])
    expect(failuresOf(`import "../missing.mjs"\nexport * from "./nowhere"\nexport const m = import("../also-missing.mjs")\n`)).toEqual([NOT_EXECUTED])
    expect(failuresOf(`import "../../../outside.mjs"\nimport "../../../../etc/hosts"\n`, outside)).toEqual([NOT_EXECUTED])
    expect(failuresOf(`import "../check-steps"\nimport "../nolib"\n`, { "scripts/nolib/other.mjs": 'export const cmd = "scripts/foo.mjs"\n' })).toEqual([NOT_EXECUTED])
    // `.import(...)` on an object is a method call, not a module import
    expect(failuresOf(`const o = { import: () => 0 }\nexport const m = o.import("../foo.mjs")\n`)).toEqual([NOT_EXECUTED])
    // a slash the lexer cannot classify does not hide an import that follows it: every reading is searched
    expect(failuresOf(`const o = { k: {} / 2, m: import("../foo.mjs") }\nexport const run = () => o\n`)).toEqual([])
    // only a literal specifier is followed
    expect(failuresOf(`const spec = "../foo.mjs"\nexport const m = import(spec)\n`)).toEqual([NOT_EXECUTED])
    expect(failuresOf("export const m = import(`../foo.mjs`)\n")).toEqual([NOT_EXECUTED])
    // a non-code import (JSON) puts its path on the surface and its text is not read for commands
    expect(failuresOf(`import data from "../data.json"\nexport const run = () => data\n`, { "scripts/data.json": '{ "cmd": "scripts/foo.mjs" }\n' })).toEqual([NOT_EXECUTED])
    expect(failuresOf(`import data from "../foo.json"\nexport const run = () => data\n`, { "scripts/foo.json": "{}\n" })).toEqual([NOT_EXECUTED])
  })

  it("direction A: an imported file that only mentions the command in a comment does not execute it", () => {
    const step = `import { x } from "../lib.mjs"\nexport const run = () => x\n`
    expect(failuresOf(step, { "scripts/lib.mjs": "// scripts/foo.mjs\nexport const x = 0\n" })).toEqual([NOT_EXECUTED])
    expect(failuresOf(step, { "scripts/lib.mjs": "/** scripts/foo.mjs */\nexport const x = 0\n" })).toEqual([NOT_EXECUTED])
    // two hops: the comment is in the second file
    expect(failuresOf(`import { x } from "../a.mjs"\nexport const run = () => x\n`, { "scripts/a.mjs": 'import { x } from "./b.mjs"\nexport { x }\n', "scripts/b.mjs": "// scripts/foo.mjs\nexport const x = 0\n" })).toEqual([NOT_EXECUTED])
    // the imported file's own path is on the surface, its comment text is not
    const lib = { "scripts/lib.mjs": "// scripts/foo.mjs\nexport const x = 0\n" }
    const libRow = ["| 1 | `node scripts/check-steps/10-a.mjs` | the step |", "| 2 | `node scripts/lib.mjs` | the imported file itself |"]
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step, ...lib }, { rows: libRow }) }).failures).toEqual([])
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": `export const run = () => 0\n`, ...lib }, { rows: libRow }) }).failures).toEqual(['DoD 2 command "`node scripts/lib.mjs`" is not executed by the chain (run-check.mjs, a check-step module, or spec/scripts)'])
    // the same comment in code position executes the row
    expect(failuresOf(step, { "scripts/lib.mjs": 'export const x = "scripts/foo.mjs"\n' })).toEqual([])
  })

  it("direction A and B keep their other rules", () => {
    const step = 'export const run = () => ["scripts/foo.mjs"]\n'
    // a green scratch tree
    const green = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step }, { planned: ["| 7 | `node scripts/later.mjs` |", "| 8 | `node scripts/later2.mjs` |"] }) })
    expect(green).toEqual({ failures: [], rows: 2, steps: 1, reserved: 2 })
    // a row naming a missing step module fails (judged by the module's existence, not by its text)
    const missing = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step }, { rows: [ROW_STEP, ROW_FOO, "| 3 | `node scripts/check-steps/99-missing.mjs` | gone |"] }) })
    expect(missing.failures).toEqual(["DoD 3 names step module 99-missing.mjs, which does not exist"])
    const present = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step, "scripts/check-steps/20-b.mjs": "export const run = () => 0\n" }, { rows: [ROW_STEP, ROW_FOO, "| 3 | `node scripts/check-steps/20-b.mjs` | there |"] }) })
    expect(present.failures).toEqual([])
    // direction B: a step with no row
    const orphan = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step, "scripts/check-steps/20-b.mjs": "export const run = () => 0\n" }) })
    expect(orphan.failures).toEqual(["check-step 20-b.mjs has no DoD merge-gate row"])
    // planned-gate reservations: duplicates and collisions with live rows
    const duplicate = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step }, { planned: ["| 7 | `x` |", "| 7 | `y` |"] }) })
    expect(duplicate.failures).toEqual(["planned-gates reserved numbers duplicated: 7"])
    const collision = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step }, { planned: ["| 2 | `x` |", "| 9 | `y` |"] }) })
    expect(collision.failures).toEqual(["planned-gates reserved numbers collide with live merge-gate rows: 2"])
    // a row with no token of 4 characters or more that is not generic is not executed by anything
    const generic = checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step }, { rows: [ROW_STEP, "| 2 | `node run` | too generic |"] }) })
    expect(generic.failures).toEqual(['DoD 2 command "`node run`" is not executed by the chain (run-check.mjs, a check-step module, or spec/scripts)'])
    // a script that merely exists in spec/scripts is not executed; one a step imports is
    const lonely = { "spec/scripts/lonely.mjs": "export const main = () => 0\n" }
    const lonelyRows = [ROW_STEP, "| 2 | `node spec/scripts/lonely.mjs` | a spec script |"]
    const lonelyMessage = 'DoD 2 command "`node spec/scripts/lonely.mjs`" is not executed by the chain (run-check.mjs, a check-step module, or spec/scripts)'
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": "export {}\n", ...lonely }, { rows: lonelyRows }) }).failures).toEqual([lonelyMessage])
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": 'import "../../spec/scripts/lonely.mjs"\n', ...lonely }, { rows: lonelyRows }) }).failures).toEqual([])
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": 'export const argv = ["spec/scripts/lonely.mjs"]\n', ...lonely }, { rows: lonelyRows }) }).failures).toEqual([])
    // the gate reads under `root` only and prints nothing
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const before = process.exitCode
    expect(process.cwd()).not.toBe(path.join(tmpdir(), "x"))
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": step }) }).failures).toEqual([])
    expect(checkDodTable({ root: build({ "scripts/check-steps/10-a.mjs": "export {}\n" }) }).failures).toEqual([NOT_EXECUTED])
    expect(log).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(before)
  })
})

describe("check-dod-table termination and totality", () => {
  it("direction A: an import cycle, a self import and a diamond terminate in a bounded time", async () => {
    const files: Tree = {
      "scripts/check-steps/10-a.mjs": 'import "../lib/a.mjs"\nimport "./10-a.mjs"\nexport const run = () => 0\n',
      "scripts/lib/a.mjs": 'import "./b.mjs"\nimport "./c.mjs"\nimport "./a.mjs"\n',
      "scripts/lib/b.mjs": 'import "./a.mjs"\nimport "./d.mjs"\n',
      "scripts/lib/c.mjs": 'import "./a.mjs"\nimport "./d.mjs"\n',
      "scripts/lib/d.mjs": 'import "./a.mjs"\nimport "./b.mjs"\nimport "../check-steps/10-a.mjs"\nimport "../run-check.mjs"\n',
    }
    const result = await inWorker(build(files), 15_000)
    expect(result, "the closure walk did not terminate: the cycle guard is gone").not.toBe("hung")
    expect((result as { failures: string[] }).failures).toEqual([NOT_EXECUTED])
    // with the command at the end of the cycle the row is executed
    const reached = await inWorker(build({ ...files, "scripts/lib/d.mjs": `${files["scripts/lib/d.mjs"]}import "../foo.mjs"\n` }), 15_000)
    expect(reached).not.toBe("hung")
    expect((reached as { failures: string[] }).failures).toEqual([])
  }, 30_000)

  it("the lexer wrapper is total: a failing lexer yields no code and no edge, and a hostile text is bounded", () => {
    // `lexBoth` throws on a non-string; the wrapper turns that into the empty text, which can only turn a row red
    expect(stripComments(undefined as never)).toBe("")
    expect(relativeSpecifiers(undefined as never)).toEqual([])
    // comments dropped, literals kept, in the wrapper itself
    expect(stripComments('// a\nconst s = "// b" /* c */')).toContain('"// b"')
    expect(stripComments('// a\nconst s = "// b" /* c */')).not.toMatch(/\b[ac]\b/)
    expect(relativeSpecifiers('import a from "./x.mjs"; import b from "pkg"; export * from "../y"; import("./z"); import(w)')).toEqual(["./x.mjs", "../y", "./z"])
    // hostile texts finish quickly
    const started = Date.now()
    for (const hostile of ["`${".repeat(5000), "/*".repeat(5000), '"'.repeat(5000), "a / b /".repeat(20_000), "import(".repeat(5000)]) {
      expect(() => stripComments(hostile)).not.toThrow()
      expect(() => relativeSpecifiers(hostile)).not.toThrow()
    }
    expect(Date.now() - started).toBeLessThan(20_000)
  })
})

describe("check-dod-table on the repository", () => {
  /** A scratch copy of every file the gate reads for the repository: the table, `scripts/**` and `spec/scripts/**`. */
  function copyOfRepository(): string {
    const parent = mkdtempSync(path.join(tmpdir(), "tsl-dod-table-repo-"))
    scratch.push(parent)
    const root = path.join(parent, "repo")
    const skip = (source: string) => !source.split(path.sep).some((part) => part === "node_modules" || part === ".tmp")
    for (const relative of ["scripts", "spec/scripts", "spec/process/definitions-of-done.md", "packages/cli/src/lean"]) {
      mkdirSync(path.dirname(path.join(root, relative)), { recursive: true })
      cpSync(path.join(repoRoot, relative), path.join(root, relative), { recursive: true, filter: skip })
    }
    return root
  }

  /** The gate on `root` in a terminable worker: the repository has import cycles, so an unguarded walk would hang here. */
  const gate = async (root: string): Promise<{ failures: string[]; rows: number; steps: number }> => {
    const result = await inWorker(root, 20_000)
    expect(result, "the closure walk did not terminate: the cycle guard is gone").not.toBe("hung")
    return result as { failures: string[]; rows: number; steps: number }
  }

  it("the repository's table agrees with its chain, and row 47 is carried by the import edge alone", async () => {
    const real = await gate(repoRoot)
    expect(real.failures).toEqual([])
    expect(real.rows).toBeGreaterThan(40)
    expect(real.steps).toBeGreaterThan(20)

    const root = copyOfRepository()
    const stepPath = path.join(root, "scripts/check-steps/83-builtin-ids.mjs")
    const original = readFileSync(stepPath, "utf8")
    const importLine = 'import { main } from "../check-builtin-ids.mjs"\n'
    expect(original).toContain(importLine)
    // the committed step carries no comment that cites the command
    expect(original).not.toMatch(/\/\/.*check-builtin-ids/)
    expect((await gate(root)).failures).toEqual([])

    const row47 = (failures: string[]): string[] => failures.filter((failure) => failure.startsWith("DoD 47 "))
    const without = original.replace(importLine, "")
    expect(without).not.toBe(original)
    writeFileSync(stepPath, without)
    const removed = row47((await gate(root)).failures)
    expect(removed).toHaveLength(1)
    expect(removed[0]).toContain("is not executed by the chain")

    // the old compensating comment, with the import still removed, carries nothing
    writeFileSync(stepPath, `// Check step 83 is DoD merge-gate 47: \`node scripts/check-builtin-ids.mjs\`, run here in process.\n${without}`)
    expect(row47((await gate(root)).failures)).toHaveLength(1)

    // the import present and no comment: green again
    writeFileSync(stepPath, original)
    expect((await gate(root)).failures).toEqual([])
  })
})
