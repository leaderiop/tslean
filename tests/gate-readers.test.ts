import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { chosenFor, leftOut, NAMES_ONLY, speaksForTree } from "../scripts/check-gate-readers.mjs"
import { CHECKS, DATA_READERS, DOCUMENT_READERS, pick, SCRIPT_STEPS, unknownPaths } from "../scripts/lib/gate-rules.mjs"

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
    expect(names("Contracts/README.md")).toEqual([...names(), "lean-build", "document-readers", "script-steps", "script-steps-lean"])
    expect(names(".github/README.md")).toEqual([...names(), "document-readers"])
    expect(names(".agents/001-alonzo-church.md", ".harness/01-idea/README.md", "PRD.md", "LICENSE")).toEqual(names())
  })

  it("what decides how everything runs, what most tests read, and what nobody has looked at still asks for every check", () => {
    for (const file of ["fixtures/apps/ledger-service.ts", "fixtures/tsconfig.json", "fixtures/new/x.json", "fixtures/golden/new/x.json", "fixtures/golden/x.txt", "patches/a.patch", ".gitignore", "lake-manifest.json", "src/extract.ts"]) {
      expect(unknownPaths([GOLDEN, file]), file).toEqual([file])
    }
  })

  /** What a check runs for the changed files, as one text for each command. */
  const commands = (...files: string[]): string[] =>
    pick(files).filter(({ check }) => check.name.startsWith("script-steps")).flatMap(({ check, paths, everything }) =>
      (typeof check.run === "function" ? check.run({ paths, tasks: [], everything }) : check.run).map((command) => /[\w-]+\.(?:mjs|ts)(?= --validate|$)/.exec(command.join(" "))![0]))

  it.each([
    ["a field taken out of a contract", ["Contracts/payment-gateway.json"], ["check-contracts.mjs", "verification-report.ts"]],
    ["a space in a source map", ["fixtures/golden/authorization-service.map.json"], ["check-source-maps.mjs"]],
    ["a file of the first corpus", ["fixtures/corpus/negative/E011-bad-union.ts"], ["extraction-dashboard.ts"]],
    ["the document of the IR", ["spec/components/002-effect-ir-v1.md"], ["check-ir-doc.mjs"]],
    ["one of the scripts", ["spec/scripts/extraction-dashboard.ts"], ["extraction-dashboard.ts"]],
    ["a golden of the new extractor", [GOLDEN], []],
    ["a path without a rule", ["src/elir.ts"], ["check-contracts.mjs", "check-source-maps.mjs", "check-ir-doc.mjs", "verification-report.ts", "extraction-dashboard.ts"]],
  ])("%s asks for the scripts of the full check that read it, which no test file runs", (_what, files, scripts) => {
    expect(commands(...files)).toEqual(scripts)
  })

  it("every script step of the full check is in the table", () => {
    const { stdout } = spawnSync("node", ["scripts/run-check.mjs", "--list"], { cwd: ROOT, encoding: "utf8" })
    const listed = stdout.split("\n").flatMap((name) => (name.startsWith("script:") ? [name.slice("script:".length)] : []))
    expect(listed.length).toBeGreaterThan(0)
    expect(SCRIPT_STEPS.map(({ command }) => /([\w-]+)\.(?:mjs|ts)(?: |$)/.exec(command.join(" "))![1]).sort()).toEqual(listed.sort())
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

  it("a record counts for this tree when it fits, or when the code it was made with is the same; one of other code does not", () => {
    const files = (states: Record<string, string>) => ({ state: (file: string) => states[file] ?? "absent" })
    const here = files({ "packages/cli/test/support/a.ts": "1", [GOLDEN]: "x" })
    const looks = ["packages/cli/test/support/a.ts", GOLDEN]
    const commit = "a".repeat(40)
    const from = (states: Record<string, string> | null) => speaksForTree({ commit, looks }, here, () => (states === null ? null : files(states)))
    expect(from({ "packages/cli/test/support/a.ts": "1", [GOLDEN]: "y" })).toBe(true)
    expect(from({ "packages/cli/test/support/a.ts": "2", [GOLDEN]: "x" })).toBe(false)
    expect(from({ [GOLDEN]: "x" })).toBe(false)
    expect(from(null)).toBe(false)
    expect(speaksForTree({ commit: `${commit} with changes`, looks }, here, () => here)).toBe(false)
    expect(speaksForTree({ fits: true, commit: null, looks }, here, () => null)).toBe(true)
  })

  it("without records it says that it compared nothing, and is no failure", () => {
    const { status, stdout } = spawnSync("node", ["scripts/check-gate-readers.mjs"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "true" } })
    expect({ status, stdout }).toEqual({ status: 0, stdout: "check-gate-readers: nothing compared: there are no records here\n" })
  })
})
