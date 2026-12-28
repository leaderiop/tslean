import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { chosenFor, leftOut, NAMES_ONLY } from "../scripts/check-gate-readers.mjs"
import { CHECKS, DATA_READERS, DOCUMENT_READERS, pick, unknownPaths } from "../scripts/lib/gate-rules.mjs"

/** T-P6-480: a changed data file asks for the checks that read it, and the records of the tests say when a reader is missing. */

const ROOT = path.resolve(import.meta.dirname, "..")
const GOLDEN = "fixtures/golden/tsir/apps__ledger-service.tsir.json"
const names = (...paths: string[]): string[] => pick(paths).map(({ check }) => check.name)
const read = (reads: Record<string, string[]>) => new Map(Object.entries(reads).map(([test, looks]) => [test, { looks }]))

describe("data files in the table of the gate (T-P6-480)", () => {
  it("a golden asks for what reads it, and not for every check", () => {
    const asked = names(GOLDEN).slice(names().length)
    expect(asked).toEqual(["lean-build", "outcomes", "emission", "digest", "drt-pr", "report-claims", "data-readers"])
    const chosen = chosenFor(GOLDEN)
    for (const test of ["packages/cli/test/verify.test.ts", "packages/translate/test/oracle.test.ts", "tests/drt-mutation-fresh.test.ts"]) expect(chosen(test), test).toBe(true)
    expect(chosen("packages/translate/test/loops.test.ts")).toBe(false)
  })

  it("a document asks for its readers without a build of Lean; the notes of the agents and of the process ask for nothing more", () => {
    expect(names("Contracts/README.md")).toEqual([...names(), "document-readers"])
    expect(names(".agents/001-alonzo-church.md", ".harness/01-idea/README.md", "PRD.md", "LICENSE")).toEqual(names())
  })

  it("what decides how everything runs, what most tests read, and what nobody has looked at still asks for every check", () => {
    for (const file of ["fixtures/apps/ledger-service.ts", "fixtures/tsconfig.json", "fixtures/new/x.json", "fixtures/golden/new/x.json", "fixtures/golden/x.txt", "patches/a.patch", ".gitignore", "lake-manifest.json", "src/extract.ts"]) {
      expect(unknownPaths([GOLDEN, file]), file).toEqual([file])
    }
  })

  it("each named reader is a test file, and each row knows a file of the repository", () => {
    const tracked = spawnSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).stdout.split("\0")
    for (const [pattern, tests] of [...DATA_READERS, ...DOCUMENT_READERS]) {
      for (const test of tests) expect(existsSync(path.join(ROOT, test)), `${pattern}: ${test}`).toBe(true)
      const [start, end] = pattern.split("*") as [string, string?]
      expect(tracked.some((file) => file.startsWith(start) && (end === undefined || file.includes(end))), pattern).toBe(true)
    }
  })
})

describe("the guard over the records (T-P6-480)", () => {
  it("names a reader that no rule chooses, for the files it reads", () => {
    const records = read({ "packages/cli/test/verify.test.ts": [GOLDEN], "packages/smt/test/solve.test.ts": [GOLDEN, "packages/smt/src/solve.ts"], "tests/a.test.ts": ["docs/cli.md"] })
    expect(leftOut([GOLDEN, "docs/cli.md", "packages/smt/src/solve.ts", "README.md"], records)).toEqual([
      { file: GOLDEN, tests: ["packages/smt/test/solve.test.ts"] },
      { file: "docs/cli.md", tests: ["tests/a.test.ts"] },
    ])
  })

  it("is red when a row is taken out of the table", () => {
    const without = CHECKS.filter(({ name }) => name !== "data-readers")
    const table = { choose: (paths: string[]) => pick(paths, without), unknown: (paths: string[]) => unknownPaths(paths, without) }
    const records = read({ "packages/translate/test/oracle.test.ts": [GOLDEN] })
    expect(leftOut([GOLDEN], records)).toEqual([])
    expect(leftOut([GOLDEN], records, table)).toEqual([{ file: GOLDEN, tests: ["packages/translate/test/oracle.test.ts"] }])
  })

  it("a file without a rule asks for everything, so it leaves nobody out; sources and tests have rules of folders", () => {
    expect(leftOut(["fixtures/apps/ledger-service.ts", "lean/TsLean/Value.lean"], read({ "tests/a.test.ts": ["fixtures/apps/ledger-service.ts", "lean/TsLean/Value.lean"] }))).toEqual([])
  })

  it("a whole suite chooses its test files; single tests by `-t` count where the path asked for the check, not in one that always runs", () => {
    expect(chosenFor("fixtures/analyze-claims/README.md")("packages/cli/test/any.test.ts")).toBe(true)
    expect(chosenFor("spec/components/007-ownership-tier1.md")("packages/cli/test/drt-zones.test.ts")).toBe(true)
    expect(chosenFor("spec/components/007-ownership-tier1.md")("packages/front/test/ownership-integration.test.ts")).toBe(false)
  })

  it("those that see only names are left out by name, with the reason", () => {
    const [test] = NAMES_ONLY.keys()
    expect(leftOut(["docs/cli.md"], read({ [test!]: ["docs/cli.md"] }))).toEqual([])
    for (const [file, why] of NAMES_ONLY) expect([existsSync(path.join(ROOT, file)), why.length > 10], file).toEqual([true, true])
  })

  it("without records it says that it compared nothing, and is no failure", () => {
    const { status, stdout } = spawnSync("node", ["scripts/check-gate-readers.mjs"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "true" } })
    expect({ status, stdout }).toEqual({ status: 0, stdout: "check-gate-readers: nothing compared: there are no records here\n" })
  })
})
