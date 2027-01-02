import { spawnSync } from "node:child_process"
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, utimesSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { checkProfile, excludedTests } from "../scripts/lib/check-profile.mjs"
import { timeOfFiles } from "../scripts/lib/file-time.mjs"
import { readLog, staticImports, testFiles, worktree, writeRecord } from "../scripts/lib/test-record.mjs"
import { chosenFor, leftOut, lastLine, listers, LISTS_ELSEWHERE, LISTS_SOURCES_LATER, NAMES_ONLY, recordFor, recordsHere, rowFor, sourceListers, speaksForTree, unmeasured } from "../scripts/check-gate-readers.mjs"
import { BROKEN_LOG } from "../scripts/tests-of-packages.mjs"
import { CHECKS, DATA_READERS, DOCUMENT_READERS, ONLY_IN_THE_FULL_CHECK, pick, RUN_UNDER_ANOTHER_NAME, SCRIPT_STEPS, unknownPaths } from "../scripts/lib/gate-rules.mjs"
import { IN_SHARED_MODULES_ONLY, planLeftOut, scenariosLeftOut, trialLeftOut } from "../scripts/check-gate-readers.mjs"

/** T-P6-480: a changed data file asks for the checks that read it, and the records of the tests say when a reader is missing. */

const ROOT = path.resolve(import.meta.dirname, "..")
const GOLDEN = "fixtures/golden/tsir/apps__ledger-service.tsir.json"
const names = (...paths: string[]): string[] => pick(paths).map(({ check }) => check.name)
/** The commands of the check of this name for these paths. */
const commandsOf = (name: string, paths: readonly string[]): readonly (readonly string[])[] => {
  const { run } = CHECKS.find((check) => check.name === name)!
  return typeof run === "function" ? run({ paths, tasks: [], everything: false }) : run
}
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

  it("a list on trial names what the records of its tests have read, also a folder that is listed; what git does not know and other tests say nothing (T-P6-853)", () => {
    const check = { name: "c", seconds: 1, when: ["asks/"], trial: { tests: ["t/one-*"], reads: ["has/"] }, run: [], why: "w" }
    const [first, second] = [{ looks: ["t/one-1.test.ts", "asks/a", "has/a", "lacks/a", "not-tracked"], lists: ["has", "lacks/folder", "no-folder"] }, { looks: ["lacks/b", "has/a"], lists: [] }]
    const records = [["t/one-1.test.ts", first], ["t/one-1.test.ts", second], ["t/two.test.ts", { looks: ["lacks/c"], lists: [] }]]
    const tracked = ["t/one-1.test.ts", "asks/a", "has/a", "lacks/a", "lacks/b", "lacks/c", "lacks/folder/x"]
    const said = [["lacks/a", first], ["lacks/folder/", first], ["lacks/b", second]].map(([file, record]) => ({ check: "c", test: "t/one-1.test.ts", file, record }))
    expect(trialLeftOut(tracked, records, [check]), "each kept record counts").toEqual(said)
    expect(CHECKS.filter(({ trial }) => trial !== undefined).map(({ name }) => name)).toEqual(["throw-free"])
  })

  it("a scenario reads a helper of a test, and no rule starts it: named; what the rules have, what runs every test alike, and another test's helper are not (T-P6-754)", () => {
    const scenario = "features/a.steps.test.ts"
    const helper = "packages/front/test/support/new-helper.ts"
    const known = ["tests/support/run-command.mjs", "packages/front/src/a.ts", "lean/TsLean/Value.lean", "scripts/lib/test-record-run.mjs"]
    const records = read({ [scenario]: [helper, ...known], "packages/front/test/b.test.ts": [helper, "packages/front/test/support/other.ts"] })
    expect(scenariosLeftOut([helper, ...known, "packages/front/test/support/other.ts"], records)).toEqual([{ file: helper, tests: [scenario] }])
  })

  it("what only the shared translation of a full check looks at is no read of a scenario, and no scenario imports it (T-P6-872)", () => {
    const scenarios = globSync("features/*.test.ts", { cwd: ROOT })
    expect(scenarios.length).toBeGreaterThan(0)
    expect(scenariosLeftOut(IN_SHARED_MODULES_ONLY, read({ [scenarios[0]!]: [...IN_SHARED_MODULES_ONLY] }))).toEqual([])
    const tree = worktree(ROOT)
    const known = new Map()
    for (const scenario of scenarios) expect([...staticImports(tree, scenario, known)].filter((file) => IN_SHARED_MODULES_ONLY.includes(file)), scenario).toEqual([])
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

  it("a proof about the first extractor, and its library, ask for the older checks", () => {
    for (const file of ["proof/Proof/PaymentPort.lean", "lean/EffectLean/Core.lean", "lean/EffectLean.lean"]) expect(names(file), file).toContain("first-proofs")
    expect(names("proof/TsLeanProofs/Apps.lean")).not.toContain("first-proofs")
  })

  it("each named reader is a test file, and each row knows a file of the repository", () => {
    const tracked = spawnSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout.split("\0")
    for (const [pattern, tests] of [...DATA_READERS, ...DOCUMENT_READERS]) {
      for (const test of tests) expect(existsSync(path.join(ROOT, test)), `${pattern}: ${test}`).toBe(true)
      const [start, end] = pattern.split("*") as [string, string?]
      expect(tracked.some((file) => file.startsWith(start) && (end === undefined || file.includes(end))), pattern).toBe(true)
    }
  })
})

describe("each step of the full check (T-P6-480)", () => {
  const listed = spawnSync("node", ["scripts/run-check.mjs", "--list"], { cwd: ROOT, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout.trimEnd().split("\n")
  /** All that the gate runs when a path has no rule. */
  const commands = pick(["goal.txt"]).flatMap(({ check, paths, everything }) => (typeof check.run === "function" ? check.run({ paths, tasks: ["T-X-1"], everything }) : check.run))
  const words = new Set(commands.flat())
  const base = (file: string): string => path.basename(file).replace(/\.(?:mjs|ts)$/, "")
  const scripts = new Set([...words].filter((word) => /^(?:spec\/)?scripts\/.*\.(?:mjs|ts)$/.test(word)).map(base))
  const isRun = (step: string): boolean => {
    const [group, name] = step.split(":") as [string, string?]
    const other = RUN_UNDER_ANOTHER_NAME.get(step)
    if (other !== undefined) return chosenFor("goal.txt")(other) || words.has(other)
    return words.has(step) || (name !== undefined && (words.has(`${group}:`) || ((group === "static" || group === "script") && scripts.has(name))))
  }

  it("is run by a check of the gate, or has the reason why only the full check runs it", () => {
    expect(listed.length).toBeGreaterThan(90)
    expect(listed.filter((step) => step !== "vitest" && !isRun(step) && !ONLY_IN_THE_FULL_CHECK.has(step))).toEqual([])
    // A reason goes when the step has a check, or is gone.
    for (const [step, why] of ONLY_IN_THE_FULL_CHECK) expect([listed.includes(step), isRun(step), why.length > 20], step).toEqual([true, false, true])
    for (const step of RUN_UNDER_ANOTHER_NAME.keys()) expect(listed, step).toContain(step)
    expect(["99-new", "contract:new", "static:new", "script:new", "lake-build:New", "new"].filter(isRun)).toEqual(["contract:new", "lake-build:New"])
  })

  it("vitest: each test file is run by a check of the gate", async () => {
    const chosen = chosenFor("goal.txt")
    const excluded = excludedTests(checkProfile())
    const files = [...(await testFiles(ROOT)).keys()].filter((file) => !excluded.includes(file))
    expect(files.length).toBeGreaterThan(900)
    expect(files.filter((file) => !chosen(file))).toEqual([])
  })

  it("is in the list: what the full check runs by a name of its own, and the older steps, which it takes from the same table", () => {
    const text = readFileSync(path.join(ROOT, "scripts/run-check.mjs"), "utf8")
    const [, full] = text.split("const checkSteps = await discoverCheckSteps()")
    for (const [, name] of full!.matchAll(/mustPass\("([^"]+)"/g)) expect(listed, name).toContain(name)
    expect(full).not.toMatch(/mustPass\((?!")/)
    for (const group of new Set(listed.flatMap((step) => (step.includes(":") ? [`${step.split(":")[0]}:`] : [])))) expect(full, group).toContain(group === "check:" ? "runChecksPooled(checks)" : `runLegacy("${group}")`)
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
    const table = { choose: (paths: readonly string[]) => pick(paths, without), unknown: (paths: readonly string[]) => unknownPaths(paths, without) }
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

  it("a changed test needs a record of this tree; one whose reads nobody can list is named with its reason (T-P6-494)", () => {
    const files = ["tests/a.test.ts", "tests/b.test.ts", "tests/c.test.ts", "tests/d.test.ts", "tests/e.test.ts", "tests/f.test.ts"]
    const records = new Map([
      ["tests/a.test.ts", { fits: true, none: null, looks: ["tests/a.test.ts"] }],
      ["tests/b.test.ts", { fits: true, none: "green in vitest, red alone", looks: ["tests/b.test.ts"] }],
      ["tests/c.test.ts", { none: null, looks: ["tests/c.test.ts"] }], // of another tree
      ["tests/f.test.ts", { fits: true, none: "asks git about this repository", looks: ["tests/f.test.ts", "docs/cli.md"] }], // it runs always, and has its list
    ])
    // The imports are on its list, what it read is not.
    const broken = "packages/smt/test/g.test.ts"
    records.set(broken, { fits: true, none: readLog(Buffer.from("r\x000\0/x\0"), { root: ROOT }).none!, looks: [broken, "packages/smt/src/solve.ts"] })
    expect(unmeasured([broken], [broken], records)).toEqual({ missing: [], excused: [[broken, BROKEN_LOG]], keyless: [] })
    const never = new Map([["tests/e.test.ts", "it is in the list of known failures"]])
    expect(unmeasured([...files, "tests/heavy.test.ts"], files, records, never)).toEqual({
      missing: ["tests/c.test.ts", "tests/d.test.ts"],
      excused: [["tests/b.test.ts", "green in vitest, red alone"], ["tests/e.test.ts", "it is in the list of known failures"], ["tests/heavy.test.ts", "no run of this check profile has it"]],
      keyless: [["tests/f.test.ts", "asks git about this repository"]],
    })
    expect(unmeasured([], files, records)).toEqual({ missing: [], excused: [], keyless: [] })
  })

  it("a test that can have no key is judged by a record of the same code, whatever else changed since; one that could have a key is not (T-P6-472)", () => {
    const [mounts, other, none] = ["packages/cli/test/any-new-one.test.ts", "tests/other.test.ts", "tests/none.test.ts"] as const
    const why = "changes its view of the files (/newroot)"
    const records = new Map([
      [mounts, { none: why, looks: [mounts, GOLDEN] }],
      [other, { none: null, looks: [other, GOLDEN] }],
    ])
    const judged = (speaks?: () => boolean) => unmeasured([mounts, other, none], [mounts, other, none], records, new Map(), speaks)
    expect(judged(() => true)).toEqual({ missing: [other, none], excused: [], keyless: [[mounts, why]] })
    expect(judged(() => false)).toEqual({ missing: [mounts, other, none], excused: [], keyless: [] })
    expect(judged()).toEqual(judged(() => false))
    // What it read needs its row like that of any other.
    expect(leftOut([GOLDEN], records)).toEqual([{ file: GOLDEN, tests: [mounts, other] }])
  })

  it("another worktree that measured the same test since does not hide the record that speaks for this one (T-P6-472)", () => {
    const record = (commit: string, more: Record<string, unknown> = {}) => ({ commit, self: "s", none: "changes its view of the files (/)", ...more })
    const speaks = ({ commit }: { commit: string }) => commit === "ours"
    const [theirs, ours, older] = [record("theirs"), record("ours"), record("ours", { older: true })]
    expect(recordFor([theirs, ours, older], "s", speaks)).toBe(ours)
    expect(recordFor([theirs], "s", speaks), "it is judged by the code there").toBe(theirs)
    expect(recordFor([record("ours", { self: "another text" })], "s", speaks)).toBeUndefined()
    const green = record("ours", { none: null })
    expect([recordFor([green], "s", speaks), recordFor([green], "s", speaks, true)]).toEqual([undefined, green])
  })

  it("the gate hands it the changed test files that are there, and nothing for a change that brings none", () => {
    const command = ["node", "scripts/check-gate-readers.mjs", "--any"]
    expect(commandsOf("gate-readers", ["tests/gate.test.ts", "tests/gone.test.ts", "tests/support/gate-world.ts"])).toEqual([[...command, "tests/gate.test.ts"]])
    // It decides with the lists, and with the functions beside them (T-P6-815).
    for (const file of ["scripts/lib/gate-rules.mjs", "scripts/lib/gate-words.mjs"]) {
      expect(pick([file]).map(({ check }: { check: { name: string } }) => check.name), file).toContain("gate-readers")
      expect(commandsOf("gate-readers", [file]), file).toEqual([command])
    }
  })

  it("says which row to change", () => {
    expect(rowFor("stryker.config.gate.mjs")).toBe('the row "stryker.config*" of DATA_READERS')
    expect(rowFor("spec/process/a.md")).toBe('the row "spec/process/" of DOCUMENT_READERS')
    expect(rowFor("docs/cli.md")).toContain("a new row of DATA_READERS")
  })

  it("names a test that lists the test files and that no first check starts when one of them changes (T-P6-494, T-P6-645)", () => {
    const tests = ["a", "b", "c", "d"].map((name) => `tests/${name}.test.ts`)
    const smt = ["a", "b", "c"].map((name) => `packages/smt/test/${name}.test.ts`)
    const files = [...tests, ...smt]
    const left = (looks: string[], test = "tests/a.test.ts") => listers(files, read({ [test]: [test, ...looks] }))
    expect(left([...tests, ...smt])).toEqual([{ test: "tests/a.test.ts", folders: ["tests", "packages/smt/test"] }])
    expect(left(tests.slice(1, 3)), "two of the three others").toEqual([{ test: "tests/a.test.ts", folders: ["tests"] }])
    expect(left(tests.slice(1, 2)), "one of the three others").toEqual([])
    expect(left(smt, "packages/smt/test/a.test.ts"), "its own suite runs it, but no first check").toEqual([{ test: "packages/smt/test/a.test.ts", folders: ["packages/smt/test"] }])
    expect(left(files, "tests/run-check.test.ts"), "it has a row").toEqual([])
    const without = CHECKS.filter(({ name }) => name !== "test-lists")
    expect(listers(files, read({ "tests/run-check.test.ts": tests }), { choose: (paths: readonly string[]) => pick(paths, without) })).toEqual([{ test: "tests/run-check.test.ts", folders: ["tests"] }])
    for (const [file, why] of LISTS_ELSEWHERE) {
      expect(left(files, file), file).toEqual([])
      expect([existsSync(path.join(ROOT, file)), why.length > 10], file).toEqual([true, true])
    }
  })

  it("names a test that lists the sources of a package and is in no first check (T-P6-724)", () => {
    const listed = (test: string, ...lists: string[]) => new Map([[test, { looks: [], lists }]])
    const front = ["packages/front/src", "packages/front/src/lower"]
    expect(sourceListers(listed("tests/a.test.ts", ...front))).toEqual([{ test: "tests/a.test.ts", folders: ["packages/front/src"] }])
    expect(sourceListers(listed("tests/a.test.ts", "packages/front/src/registry", "scripts")), "what a program lists when it runs").toEqual([])
    expect(sourceListers(listed("tests/import-layers.test.ts", ...front)), "`source-readers` has it").toEqual([])
    const without = CHECKS.filter(({ name }) => name !== "source-readers")
    expect(sourceListers(listed("tests/import-layers.test.ts", ...front), { choose: (paths: readonly string[]) => pick(paths, without) })).toHaveLength(1)
    for (const [file, why] of LISTS_SOURCES_LATER) {
      expect(sourceListers(listed(file, ...front)), file).toEqual([])
      expect([existsSync(path.join(ROOT, file)), why.length > 10], file).toEqual([true, true])
    }
  })

  it("a finding of a record of other code is no `ok`: the last line says what is owed, and how to ask now", () => {
    expect(lastLine([], "3 of 4")).toBe("check-gate-readers: ok: the gate chooses every known reader of a data file and every test that lists the others (3 of 4)")
    const owed = lastLine(["tests/b.test.ts", "tests/a.test.ts", "tests/b.test.ts"], "3 of 4")
    expect(owed).toMatch(/^check-gate-readers: OWED: 2 test files are named above\. .*a gate that runs them will be red/)
    expect(owed).toContain("Ask now: node scripts/test-record.mjs run tests/a.test.ts tests/b.test.ts, then this check again (3 of 4)")
    expect(owed).not.toContain("ok")
  })

  it("names a test that reads a task file and is not among the checks of the plan (T-P6-601)", () => {
    const records = new Map([
      ["tests/new.test.ts", { looks: ["src/a.ts", ".plan/phases/P6/tasks/T-P6-1.md"] }],
      ["tests/tracker.test.ts", { looks: [".tasks/TRACKER.md"] }],
      ["tests/other.test.ts", { looks: [".plan/mutation-scope.json", ".plan/phases/.gitattributes"] }],
      ["tests/law.test.ts", { looks: [".plan/PROTOCOL.md"] }],
      ["tests/lean-canary.test.ts", { looks: [".plan/phases/P6/tasks/T-P6-1.md"] }],
      ["tests/load-flakes.test.ts", { looks: [".plan/TRACKER.md"] }],
    ])
    expect(planLeftOut(records)).toEqual([{ test: "tests/new.test.ts", file: ".plan/phases/P6/tasks/T-P6-1.md" }, { test: "tests/tracker.test.ts", file: ".tasks/TRACKER.md" }, { test: "tests/law.test.ts", file: ".plan/PROTOCOL.md" }])
    // The one that was forgotten first: a task that closes made it red, and the plan checks were green.
    expect(planLeftOut(records, { readers: [] }).map(({ test }) => test)).toContain("tests/lean-canary.test.ts")
  })

  it("the question after each suite is about the records written since a time, and names no changed test: one without a record is for the end (T-P6-595)", async () => {
    const changed = "tests/gate-readers.test.ts"
    const { check, paths } = pick([changed]).find((each) => each.check.name === "gate-readers")!
    expect(commandsOf("gate-readers", paths).flat()).toContain(changed)
    expect(check.early!(5)).toEqual(["node", "scripts/check-gate-readers.mjs", "--any", "--since", "5"])
    const directory = mkdtempSync(path.join(tmpdir(), "gate-readers-"))
    try {
      // A record says the end of its run by the clock of the process, and `--since` is about the time of its file: a run for a record moves the first only (T-P6-675).
      const now = Date.now()
      const written = timeOfFiles(directory)! - 30_000
      const record = (file: string, endedAt: number): void =>
        writeRecord(directory, { file, endedAt, startedAt: endedAt, counts: { passed: 1 }, ms: 1, root: ROOT, commit: null, self: worktree(ROOT).state(file), none: "for this row", key: null, looks: [file], lists: [] })
      record("tests/gate.test.ts", now - 60_000)
      utimesSync(path.join(directory, "tests__gate.test.ts"), new Date(written), new Date(written))
      // Its run ended before the other's record was written; its own record was held back until now.
      record("tests/gate-table.test.ts", now - 60_000)
      const since = timeOfFiles(directory)! - 20_000
      const known = async (since: number): Promise<string[]> => [...(await recordsHere(ROOT, directory, true, () => null, since)).records.keys()].sort()
      expect(await known(0)).toEqual(["tests/gate-table.test.ts", "tests/gate.test.ts"])
      expect(await known(since)).toEqual(["tests/gate-table.test.ts"])
      expect(await known(since + 60_000)).toEqual([])
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it.each([["--since", "soon"], ["--since", "5", "tests/gate.test.ts"]])("a question it does not understand is refused: %s %s", (...args) => {
    const { status, stderr } = spawnSync("node", ["scripts/check-gate-readers.mjs", ...args], { cwd: ROOT, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: { ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "" } }) // where there are records
    expect([status, stderr]).toEqual([1, expect.stringContaining("--since is a time in milliseconds, and goes without test files")])
  })

  it("without records it says that it compared nothing, and is no failure", () => {
    const { status, stdout } = spawnSync("node", ["scripts/check-gate-readers.mjs"], { cwd: ROOT, encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: { ...process.env, GITHUB_ACTIONS: "true" } })
    expect({ status, stdout }).toEqual({ status: 0, stdout: "check-gate-readers: nothing compared: there are no records here\n" })
  })
})
