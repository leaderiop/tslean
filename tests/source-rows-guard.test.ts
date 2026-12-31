import { existsSync, globSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { ALWAYS, CHECKS, pick, SOURCE_ROWS, TEST_LISTERS } from "../scripts/lib/gate-rules.mjs"
import { rowsOf, sourceRows } from "../scripts/lib/source-rows.mjs"

/**
 * T-P6-645: a test that rests on the text or the names of sources or tests alone runs in the first checks of the gate. A row of
 * packages/front/test/program-config.test.ts of this kind takes milliseconds, and turned a gate red after 69 minutes.
 */
type ParseAst = Parameters<typeof rowsOf>[2]
const { parseAst } = (await import("vitest/node" as string)) as { readonly parseAst: ParseAst }

const KEYS = "it makes the keys of a repository whose files it changes, and judges no source"
/** The tests that read a source and that no first check runs, by a part of the name, each with its reason: never a whole file, which would also excuse what is written there later. */
const LATER: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  "packages/cli/test/every-name-has-an-owner.test.ts": [["the same of what Lean made of the corpus", "it builds the corpus and asks Lean for the names in it"], ["and of a program for which the translator makes types of its own", "it runs the whole pipeline twice"]],
  "packages/cli/test/lean-compiled-files.test.ts": [["the hash is the one that Lake writes", "it reads what Lake built"]],
  "packages/cli/test/lean-judge-build.test.ts": [["is its text, and the committed hash", "it starts Lean"]],
  "packages/cli/test/verify.test.ts": [["--check on the committed corpus exits 0", "it runs the whole pipeline"]],
  "packages/drt/test/helper-ends.test.ts": [["a descendant of any depth is killed, found by", "it starts the program whose text it reads"]],
  "packages/front/test/construct-coverage.test.ts": [["has a program, or the reason why there is none", "it extracts the program of each code"]],
  "packages/front/test/front-hygiene.test.ts": [["a rule added to the script with no planted case fails", "it runs a changed copy of the script; step 70, which every gate runs first, holds the sources against the rules"]],
  "packages/front/test/panic-survivors.test.ts": [["the default path: a member union", "it extracts, and finds its line in the source"], ["a panic at the enum's initializer read", "it extracts, and finds its line in the source"]],
  "packages/translate/test/effect-oracle.test.ts": [["answers an Effect function", "it translates the corpus"]],
  "packages/translate/test/lean-names.test.ts": [["the way the committed corpus does", "it reads the corpus through its source maps, which are data"]],
  "packages/translate/test/sourcemap.test.ts": [["map verifies against the committed Lean text", "it reads the corpus through its source maps; step 79, which every gate runs first, holds the two together"], ["are the committed maps, byte for byte", "it translates the corpus"]],
  "tests/drt-mutation-key.test.ts": [
    ...["a corpus module: the mutants of it", "the oracle of a corpus module", "the source map beside a corpus module", "the line of one module in the linking root", "Shapes.lean: every mutant", "a module of the library that the oracles import", "the Lean version and the lake file", "%s: all"],
    ...["the module that runs the synthetic program", "code that no result reads", "the TypeScript of a module", "the TSIR of a module", "the assumptions of a module", "the declarations of a module as the gate sees them", "the packages the harness loads"],
  ].map((name) => [name, KEYS]),
  "tests/gate-main-moved.test.ts": [["the gate of the merged tree judges it", "it runs the gate in a repository of its own"]],
  "tests/same-installation.test.ts": [["each script that installs in a worktree names the store", "it asks git for the calls"]],
  "tests/spec-gate.test.ts": [["blocks an unwitnessed contract", "it starts Lean"], ["passes the same contract with a proven witness", "it starts Lean"]],
  "tests/test-reuse-commands.test.ts": [["other rules of the key end the records", "it runs tests in a repository of its own"], ["a file that is red alone and does not run again", "it runs tests in a repository of its own"], ...["a new commit of main does not wait for a part", "a file whose record counts in one worktree and not in that of the net", "commits of plan documents alone do not end a part", "a part whose file waits for", "a file is held back until the one beside it", "a file is held back, and the process of the one beside it dies", "the net in parts"].map((name) => [name, "it runs the net in a repository of its own, which gets a copy of the file"] as const)],
  "tests/test-record.test.ts": [["asks no user database for the names of the owners", "it starts the program whose text it reads"]],
}

type Command = readonly string[]
interface Check {
  readonly first?: boolean
  readonly when: unknown
  readonly run: readonly Command[] | ((of: { readonly paths: readonly string[]; readonly tasks: readonly string[]; readonly everything: boolean }) => readonly Command[])
}
const picked = pick as (paths: readonly string[]) => readonly { readonly check: Check; readonly paths: readonly string[] }[]
const commandsOf = ({ run }: Check, paths: readonly string[]): readonly Command[] => (typeof run === "function" ? run({ paths, tasks: [], everything: false }) : run)
const chosen = (command: Command, file: string, name: string): boolean => command.includes(file) && (!command.includes("-t") || new RegExp(command[command.indexOf("-t") + 1]!).test(name))
const always = (CHECKS as unknown as readonly Check[]).filter(({ first, when }) => first === true && when === ALWAYS).flatMap((check) => commandsOf(check, []))
/** Does a first check run this test of the file whenever one of the files that it reads changes? */
const runsFirst = (file: string, name: string, reads: readonly string[]): boolean =>
  always.some((command) => chosen(command, file, name)) ||
  reads.every((read) => picked([read.replace(/\/?[^/]*[?*].*$/, "/a.test.ts")]).filter(({ check }) => check.first === true).some(({ check, paths }) => commandsOf(check, paths).some((command) => chosen(command, file, name))))
const laterReason = (file: string, name: string): string | undefined => LATER[file]?.find(([part]) => name.includes(part))?.[1]

/** A path of the text whose beginning is in this repository: a test also writes such texts for a repository that it makes. */
const isHere = (read: string): boolean => existsSync(read.replace(/\/?[^/]*[?*].*$/, "") || ".")
const readsHere = (file: string, text: string) => sourceRows(file, text, parseAst).map(({ name, reads }) => ({ name, reads: reads.filter(isHere) })).filter(({ reads }) => reads.length > 0)
const late = (file: string, text: string): readonly string[] =>
  readsHere(file, text).filter(({ name, reads }) => !runsFirst(file, name, reads) && laterReason(file, name) === undefined).map(({ name, reads }) => `${file}: "${name}" reads ${reads.slice(0, 3).join(", ")}`)

const files = globSync(["tests/**/*.test.ts", "packages/*/test/**/*.test.ts", "features/**/*.test.ts"], { exclude: (name) => name === "node_modules" || name === "fixtures" }).sort()
const textOf = new Map(files.map((file) => [file, readFileSync(file, "utf8")]))

describe("a test that only reads sources or tests", () => {
  it("runs in a first check of the gate, or says here why not", () => {
    expect(files.length).toBeGreaterThan(1000)
    expect(
      files.flatMap((file) => late(file, textOf.get(file)!)),
      "name it in SOURCE_ROWS of scripts/lib/gate-rules.mjs, or its whole file in the check `source-readers`. One that also starts a program, extracts or translates goes into LATER here, with the reason",
    ).toEqual([])
  })

  it("each entry of SOURCE_ROWS and of LATER is one that reads a source, and the entries start no other test", () => {
    const pattern = new RegExp([...SOURCE_ROWS.values()].flat().join("|"))
    for (const [file, parts] of SOURCE_ROWS) {
      const rows = rowsOf(file, textOf.get(file)!, parseAst)
      for (const part of parts) expect(rows.filter(({ name }) => name.includes(part)), `${file}: ${part}`).toHaveLength(1)
      const others = rows.filter(({ name }) => pattern.test(name) && !parts.some((part) => name.includes(part)))
      expect(others.map(({ name }) => name), file).toEqual([])
    }
    for (const [file, parts] of Object.entries(LATER)) for (const [part, why] of parts) {
      expect(why.length).toBeGreaterThan(10)
      expect(rowsOf(file, textOf.get(file)!, parseAst).filter(({ name }) => name.includes(part)), `${file}: ${part}`).toHaveLength(1)
      expect(readsHere(file, textOf.get(file)!).filter(({ name, reads }) => name.includes(part) && !runsFirst(file, name, reads)), `${file}: ${part}`).not.toEqual([])
    }
  })

  it("a check of the test files alone is enough for one that reads no other file", () => {
    const [file, [part]] = [...TEST_LISTERS].find(([name]) => name === "tests/feature-runners.test.ts")!
    expect(runsFirst(file, part!, ["features/?"])).toBe(true)
    expect(runsFirst(file, part!, ["features/?", "scripts/lib/gate-rules.mjs"])).toBe(false)
  })

  it("the test that taught it is found, and a new one like it is red by name", () => {
    const taught = "packages/front/test/program-config.test.ts"
    expect(readsHere(taught, textOf.get(taught)!).map(({ name }) => name)).toEqual(["every file does, but those that say why not"])
    expect(late("packages/front/test/new.test.ts", textOf.get(taught)!)).toEqual([expect.stringMatching(/^packages\/front\/test\/new\.test\.ts: "every file does, but those that say why not" reads packages\/front\/test\//)])
  })
})

const HEAD = 'import { readFileSync, readdirSync, globSync } from "node:fs"\nimport path, { join } from "node:path"\nimport { repositoryRoot } from "./support/root.ts"\n'
const found = (text: string): readonly string[] => sourceRows("packages/front/test/a.test.ts", HEAD + text, parseAst).flatMap(({ reads }) => reads)

describe("what the finder follows", () => {
  it.each([
    ["a path as it is written", 'it("a", () => { readFileSync("scripts/gate.mjs", "utf8") })', "scripts/gate.mjs"],
    ["the folder of the test", 'it("a", () => { readFileSync(join(import.meta.dirname, "../src/a.ts")) })', "packages/front/src/a.ts"],
    ["a URL beside the test", 'it("a", () => { readFileSync(new URL("../src/a.ts", import.meta.url)) })', "packages/front/src/a.ts"],
    ["a URL on another", 'const HERE = new URL("../src/", import.meta.url)\nit("a", () => { readFileSync(new URL("a.ts", HERE)) })', "packages/front/src/a.ts"],
    ["the root by a helper, in a template", 'const root = repositoryRoot()\nit("a", () => { readFileSync(`${root}/packages/tsir/src/a.ts`) })', "packages/tsir/src/a.ts"],
    ["the root written out", 'const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\\/$/, ""))\nit("a", () => { readFileSync(path.join(REPO, "src", "cli.ts")) })', "src/cli.ts"],
    ["a list that is read outside the test", 'const FILES = readdirSync(join(import.meta.dirname, "../src"))\nit("a", () => { expect(FILES).toEqual([]) })', "packages/front/src"],
    ["a function that walks", 'const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => walk(join(dir, name)))\nit("a", () => { walk(join(repositoryRoot(), "packages")) })', "packages"],
    ["the names of a loop", 'it("a", () => { for (const file of ["scripts/a.mjs"]) readFileSync(file) })', "scripts/a.mjs"],
    ["the names of a callback", 'it("a", () => { ["a.mjs"].map((file) => readFileSync(join("scripts", file))) })', "scripts/a.mjs"],
    ["a glob, and what it finds", 'it("a", () => { globSync(["tests/**/*.test.ts"]).map((file) => readFileSync(file)) })', "tests/**/*.test.ts"],
    ["the names alone that a glob finds", 'it("a", () => { expect(globSync("scripts/*.mjs")).toHaveLength(1) })', "scripts/*.mjs"],
    ["a variable that is set before the tests", 'let text: string\nbeforeAll(() => { text = readFileSync("lean/TsLean/Value.lean", "utf8") })\nit("a", () => { expect(text).toBe("") })', "lean/TsLean/Value.lean"],
    ["what git lists", 'it("a", () => { run("git", ["ls-files", "-z", "packages/front/src"]) })', "packages/front/src"],
    ["one of two places", 'const at = process.env.X === "1" ? "docs/a.ts" : "scripts/a.mjs"\nit("a", () => { readFileSync(at) })', "scripts/a.mjs"],
    ["rows made of a table", 'it.each([1, 2])("a %s", () => { readFileSync("scripts/gate.mjs") })', "scripts/gate.mjs"],
    ["the names of a table", 'it.each(["a", "b"])("%s", (name) => { readFileSync(join("scripts", `${name}.mjs`)) })', "scripts/b.mjs"],
    ["whole paths of a table that has a name", 'const FILES = ["scripts/a.mjs"]\nit.each(FILES)("%s", (file) => { readFileSync(file) })', "scripts/a.mjs"],
    ["the second column of a table", 'it.each([["one", "scripts/a.mjs"]])("%s", (_, file) => { readFileSync(file) })', "scripts/a.mjs"],
    ["a table of a group", 'describe.each(["scripts/a.mjs"])("%s", (file) => { it("a", () => { readFileSync(file) }) })', "scripts/a.mjs"],
    ["the keys of an object", 'const OF = { "scripts/a.mjs": 1 }\nit("a", () => { for (const file of Object.keys(OF)) readFileSync(file) })', "scripts/a.mjs"],
    ["the values of an object", 'const OF = { one: "scripts/a.mjs" }\nit("a", () => { for (const file of Object.values(OF)) readFileSync(file) })', "scripts/a.mjs"],
    ["the entries of an object", 'const OF = { "scripts/a.mjs": 1 }\nit("a", () => { for (const [file] of Object.entries(OF)) readFileSync(file) })', "scripts/a.mjs"],
    ["a member of an object", 'const OF = { one: "scripts/a.mjs", two: "docs/b.md" }\nit("a", () => { readFileSync(OF.one) })', "scripts/a.mjs"],
    ["a member of what a function gives", 'const load = async (name: string) => { const file = join("scripts", name); return { path: file } }\nit("a", async () => { const got = await load("a.mjs"); readFileSync(got.path) })', "scripts/a.mjs"],
    ["a set", 'const FILES = new Set(["scripts/a.mjs"])\nit("a", () => { for (const file of FILES) readFileSync(file) })', "scripts/a.mjs"],
    ["a glob in a folder", 'it("a", () => { globSync("*.ts", { cwd: join(repositoryRoot(), "packages/front/src") }) })', "packages/front/src/*.ts"],
    ["a function that is handed over", 'const read = (file: string) => readFileSync(file)\nit("a", () => { ["scripts/a.mjs"].map(read) })', "scripts/a.mjs"],
    ["a test whose body has a name", 'const body = () => { readFileSync("scripts/a.mjs") }\nit("a", body)', "scripts/a.mjs"],
    ["what a parameter is when nothing is given", 'const read = (file = "scripts/a.mjs") => readFileSync(file)\nit("a", () => { read() })', "scripts/a.mjs"],
    ["what a map makes of names", 'it("a", () => { ["a"].map((name) => join("scripts", `${name}.mjs`)).forEach((file) => readFileSync(file)) })', "scripts/a.mjs"],
    ["a file that is opened", 'it("a", () => { openSync("scripts/a.mjs") })', "scripts/a.mjs"],
    ["a file that is asked for its size", 'it("a", () => { statSync("scripts/a.mjs").size })', "scripts/a.mjs"],
    ["git without a place", 'it("a", () => { run("git", ["ls-files", "-z"]) })', "packages"],
    ["git with a pattern alone", 'it("a", () => { git(ROOT, "ls-files", "*.mjs") })', "packages"],
    ["what git searches", 'it("a", () => { run("git", ["grep", "-l", "word"]) })', "packages"],
    ["where git searches", 'it("a", () => { run("git", ["grep", "-l", "word", "--", "scripts/lib"]) })', "scripts/lib"],
    ["a test behind a condition", 'it.runIf(true)("a", () => { readFileSync("scripts/gate.mjs") })', "scripts/gate.mjs"],
  ])("%s", (_, text, expected) => {
    expect(found(text)).toContain(expected)
  })

  it.each([
    ["a folder made for the test", 'const root = mkdtempSync(join(tmpdir(), "x-"))\nit("a", () => { readFileSync(join(root, "packages/front/src/a.ts")) })'],
    ["a folder that the text does not name", 'it("a", () => { readFileSync(join(process.env.X!, "packages/front/src/a.ts")) })'],
    ["a fixture", 'it("a", () => { readFileSync(join(import.meta.dirname, "fixtures/x/input.ts")) })'],
    ["the corpus that the translator wrote", 'it("a", () => { readdirSync("lean/TsLeanCorpus/Apps") })'],
    ["the other member of an object", 'const OF = { one: "scripts/a.mjs", two: "docs/b.md" }\nit("a", () => { readFileSync(OF.two) })'],
    ["the other column of a table", 'it.each([["scripts/a.mjs", "docs/b.md"]])("%s", (_, file) => { readFileSync(file) })'],
    ["a glob in a folder made for the test", 'it("a", () => { globSync("packages/**/*.ts", { cwd: mkdtempSync(join(tmpdir(), "x-")) }) })'],
    ["a grep that is not git's", 'it("a", () => { run("grep", ["-l", "word", "scripts/a.mjs"]) })'],
    ["a data file", 'it("a", () => { readFileSync("tests/known-failures.json") })'],
    ["a read that is only written down", 'it("a", () => { write(\'readFileSync("scripts/gate.mjs")\') })'],
    ["a read of another test", 'it("a", () => {})\nconst text = () => readFileSync("scripts/gate.mjs")'],
  ])("not %s", (_, text) => {
    expect(found(text)).toEqual([])
  })

  it("a name means what its own scope says", () => {
    const text = 'const file = "scripts/gate.mjs"\nit("other", () => { const file = join(tmpdir(), "scripts/a.mjs"); readFileSync(file) })\nit("this", () => { readFileSync(file) })'
    expect(sourceRows("tests/a.test.ts", HEAD + text, parseAst)).toEqual([{ name: "this", reads: ["scripts/gate.mjs"] }])
  })
})
