import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { isGiven, isKnown } from "../scripts/lib/record-key.mjs"
import { git } from "../scripts/lib/test-record.mjs"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-737: the shell of a landing place exported `MERGE=--merge`, and its gate ran again what was green at the same code. */
const REPO = path.resolve(import.meta.dirname, "..")

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("the variables that a test sees", () => {
  it("in vitest: those of the lists, and no stray one", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "variables-"))
    dirs.push(dir)
    symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules"))
    mkdirSync(path.join(dir, "tests"))
    writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n')
    writeFileSync(path.join(dir, "vitest.config.ts"), `export default { test: { pool: "forks", include: ["tests/*.test.ts"], globalSetup: [${JSON.stringify(path.join(REPO, "scripts/lib/test-variables.mjs"))}] } }\n`)
    writeFileSync(path.join(dir, "tests/a.test.ts"), 'import { expect, it } from "vitest"\nit("t", () => expect([process.env.MERGE, process.env.QADI_PIN]).toEqual([undefined, "x"]))\n')
    const { code, stdout, stderr } = runCommand(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, env: { ...process.env, MERGE: "--merge", QADI_PIN: "x" } })
    expect(code, stdout + stderr).toBe(0)
  }, 120_000)

  /**
   * Names that no shell gives to a test: words in a text of Lean, and variables that only a small program reads which a test writes or keeps as a fixture,
   * and to which another file of the tests gives them.
   */
  const WORDS = new Set(["TSL_KERNEL", "TSL_THEOREM", "TSL_PROBE", "A", "B", "X", "NAME", "NEVER", "TSL_INCREMENTAL_MODULE", "DEMO_MUTATE", "DEMO_RAW"])
  const READ = /\benv\??\.([A-Z]\w*)|\benv\["([A-Z]\w*)"\]|"((?:TSL|QADI)_[A-Z0-9_]*[A-Z0-9])"/g
  /** The comments, without a look at strings: `//` in an address and the stars of a pattern of files are none. */
  const COMMENTS = /^[ \t]*\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm
  /** The variables that `text` reads. A test that also sets one, for a program of its own, reads its own; one that only a comment sets comes from a shell. */
  const readBy = (file: string, text: string): string[] => {
    const names = [...new Set([...text.matchAll(READ)].map(([, dot, bracket, quoted]) => (dot ?? bracket ?? quoted)!))].filter((name) => !WORDS.has(name))
    const code = text.replace(COMMENTS, "")
    const isTest = /(?:^|\/)(?:tests?|features)\//.test(file)
    return isTest ? names.filter((name) => !new RegExp(String.raw`\b${name}(?::|=|"?\]? = |", ")`).test(code)) : names
  }
  const unknown = (file: string, text: string): string[] => readBy(file, text).filter((name) => !isKnown(name)).map((name) => `${file}: ${name}`)

  it("each variable that one of our sources reads is on a list of scripts/lib/record-key.mjs", () => {
    // This file holds made-up names, in a row below.
    const own = path.relative(REPO, import.meta.filename)
    const files = git(REPO, ["ls-files", "-z", "--", "scripts", "packages", "tests", "features", ":(top,glob)*.ts", ":(top,glob)*.mjs"]).split("\0").filter((file) => /\.(?:ts|mjs|js)$/.test(file) && file !== own)
    expect(files.length).toBeGreaterThan(1000)
    expect(files.flatMap((file) => unknown(file, readFileSync(path.join(REPO, file), "utf8")))).toEqual([])
  })

  it("the look at the sources sees each way to read one, and in a test not what it sets itself", () => {
    const text = 'const { env } = process\nenv.NEW_ONE; process.env.NEW_TWO; env["NEW_THREE"]; knob("TSL_NEW_FOUR", 1)'
    expect(unknown("scripts/a.mjs", text)).toEqual(["NEW_ONE", "NEW_TWO", "NEW_THREE", "TSL_NEW_FOUR"].map((name) => `scripts/a.mjs: ${name}`))
    expect(unknown("tests/a.test.ts", `${text}; run({ env: { NEW_ONE: "1" } })`)).not.toContain("tests/a.test.ts: NEW_ONE")
    for (const comment of ["/** `NEW_ONE=<i>/<n>` runs a part. */", "/**\n * NEW_ONE=1 runs all.\n */", "// NEW_ONE=1 runs all", "x() // NEW_ONE=1 runs all"]) expect(unknown("tests/a.test.ts", `${comment}\n${text}`), comment).toContain("tests/a.test.ts: NEW_ONE")
  })

  it("a variable of the session or of the run is known, and no test alone gets it", () => {
    for (const name of ["TMPDIR", "XDG_RUNTIME_DIR", "TSL_VITEST_WORKERS", "npm_command"]) expect([name, isKnown(name), isGiven(name)]).toEqual([name, true, false])
  })
})
