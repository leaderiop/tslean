import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { insideSlot, MAKERS } from "../scripts/lib/gate-rules.mjs"
import { ALL_GENERATORS, isGenerator, QUEUED_GENERATORS } from "../scripts/lib/generators.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

useCompileCache()

/** T-P6-670: the real command, queue and table in a repository of its own, whose generators are stand-ins that write down that they ran, and in which place. */

const LOADS = "gen-effect-loads"
const GOLDENS = "gen-tsir-goldens"
const CORPUS = "gen-corpus-lean"
const LOOPS = "gen-loop-examples"
const TSIR = "record-tsir"
const PAGE = "gen-unsupported-features"

let dir: string
let root: string
let slots: string

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "tsl-run-generators-"))
  root = path.join(dir, "root")
  slots = path.join(dir, "slots")
  mkdirSync(path.join(root, "scripts"), { recursive: true })
  for (const script of ["heavy", "run-generators"]) put(`scripts/${script}.mjs`, `import ${JSON.stringify(pathToFileURL(path.resolve(`scripts/${script}.mjs`)).href)}\n`)
  for (const maker of MAKERS) {
    const script = insideSlot(maker.run).find((word: string) => word.startsWith("scripts/"))
    if (script !== undefined) generator(path.basename(script, ".mjs"))
  }
  // The records of what moved nothing have a test file of their own (tests/made-record.test.ts): this one can itself run under the tracer, and no process has two.
  put("scripts/make-recorded.mjs", `import { spawnSync } from "node:child_process"
process.exitCode = spawnSync(process.argv[3], process.argv.slice(4), { stdio: "inherit" }).status
`)
  // A step is red when the file `red-<step>` is there; with `old-<step>` too, until `made.txt` is new, and then it leaves a new one.
  const left = JSON.stringify(pathToFileURL(path.resolve("scripts/lib/left-files.mjs")).href)
  generator("run-check", `const { leave } = await import(${left})
const [, , mode, kept, step] = process.argv
fs.appendFileSync(${JSON.stringify(path.join(dir, "steps"))}, [mode, kept, step, process.env.TSL_PARTIAL_OK].join(" ") + "\\n")
if (fs.existsSync("red-" + step)) process.exit(1)
if (fs.existsSync("old-" + step) && !fs.existsSync("made.txt")) { leave(process.cwd(), step, "made.txt", "new"); process.exit(1) }`)
  put("scripts/take-made.mjs", `import { copyFileSync } from "node:fs"
copyFileSync(".tmp/made/" + process.argv[2] + "/made.txt", "made.txt")
`)
  put(".gitignore", ".tmp/\n")
  // The digest is made by the command line of the project.
  put("packages/cli/src/main.ts", `import fs from "node:fs"
fs.appendFileSync(${JSON.stringify(path.join(dir, "log"))}, "digest " + process.env.TSL_HEAVY_TOKEN + "\\n")
`)
  git("init", "-q", "-b", "main")
  git("add", "-A")
  commit("0")
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const git = (...args: string[]) => outputOf("git", args, { cwd: root })
const commit = (message: string) => git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", message)
function put(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
/** Writes down its name, the token of its place, and how the queue sees that place; then does `more`. */
function generator(name: string, more = ""): void {
  put(`scripts/${name}.mjs`, `import fs from "node:fs"
const places = fs.readdirSync(process.env.TSL_SLOT_DIR).filter((entry) => entry.startsWith("slot-")).map((entry) => JSON.parse(fs.readFileSync(process.env.TSL_SLOT_DIR + "/" + entry + "/owner.json", "utf8")).generator === true)
fs.appendFileSync(${JSON.stringify(path.join(dir, "log"))}, "${name} " + process.env.TSL_HEAVY_TOKEN + " " + JSON.stringify(places) + "\\n")
${more}
`)
}
const ran = () => (existsSync(path.join(dir, "log")) ? readFileSync(path.join(dir, "log"), "utf8").trim().split("\n").map((line) => line.split(" ")) : [])
const names = () => ran().map(([name]) => name)
function start(...given: (string | { env: Record<string, string> })[]) {
  const args = given.filter((one) => typeof one === "string")
  const more = given.find((one) => typeof one !== "string")?.env
  const { code, stdout, stderr } = runCommand("node", ["scripts/run-generators.mjs", ...args], {
    cwd: root,
    env: { ...process.env, TSL_CHECK_FRESH: "1", TSL_SLOT_DIR: slots, TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_HEAVY_NO_SCOPE: "1", ...more },
  })
  return { code, out: stdout + stderr }
}
const places = (out: string) => out.match(/^heavy: slot-\S+ after /gm)?.length ?? 0

describe("run-generators.mjs: one place for all generators of a change (T-P6-670)", () => {
  it("runs those that the change asks for, in the order of the table, in one place that the queue takes for a generator's", () => {
    put("packages/front/src/new.ts", "")
    const { code, out } = start()
    expect(out).toContain("run-generators: green: ")
    expect(code).toBe(0)
    expect(names()).toEqual([LOADS, GOLDENS, LOOPS, TSIR, PAGE])
    expect(new Set(ran().map(([, token]) => token)).size).toBe(1)
    expect(ran()[0]![1]).toMatch(/./)
    expect(ran()[0]![2]).toBe("[true]")
    expect(places(out)).toBe(1)
    expect(readdirSync(slots).filter((name) => name.startsWith("slot-"))).toEqual([])
  })

  it("none starts through pnpm: that reads the load of the machine and asks its registry, so no answer of such a run could be kept (T-P6-744)", () => {
    expect([...Object.values(QUEUED_GENERATORS), ...MAKERS.map(({ run }) => run)].filter((run) => run.includes("pnpm"))).toEqual([])
  })

  it("one that is asked for only by what another wrote runs too", () => {
    generator(CORPUS, 'fs.mkdirSync("lean/TsLeanCorpus", { recursive: true }); fs.writeFileSync("lean/TsLeanCorpus/Shapes.lean", "")')
    git("add", "-A")
    commit("1")
    put("fixtures/golden/tsir/a.json", "")
    expect(start().code).toBe(0)
    expect(names()).toEqual([GOLDENS, CORPUS, "gen-lean-tokens", "digest"])
  })

  it("takes no place when none is asked for, and says so; a change that is committed counts since the base", () => {
    put("docs/notes.md", "")
    const none = start()
    expect(none).toMatchObject({ code: 0, out: expect.stringContaining("no place in the queue is taken") })
    expect(existsSync(slots)).toBe(false)
    git("switch", "-q", "-c", "task")
    put("scripts/grids/new.mjs", "")
    git("add", "-A")
    commit("grids")
    expect(start("HEAD").out).toContain("no place in the queue is taken")
    expect(start("main").code).toBe(0)
    expect(names()).toEqual(["gen-lean-grids"])
  })

  it("the first red one ends it with its exit code, and is named", () => {
    generator(LOOPS, "process.exit(7)")
    put("packages/front/src/new.ts", "")
    const { code, out } = start()
    expect(code).toBe(7)
    expect(out).toContain(`RED: node --experimental-strip-types scripts/${LOOPS}.mjs ended with exit code 7`)
    expect(names().at(-1)).toBe(LOOPS)
    expect(names()).not.toContain(TSIR)
  })

  it("--long runs the check-steps that the gate would, in one place; it takes the file of one that is old, and that one runs once more (T-P6-684)", () => {
    put("packages/front/src/new.ts", "")
    put("old-88-census-generality-fresh", "")
    const { code, out } = start("--long")
    expect(out).toMatch(/MOVED made\.txt: read and commit/)
    expect(code).toBe(0)
    expect(readFileSync(path.join(root, "made.txt"), "utf8")).toBe("new")
    const steps = readFileSync(path.join(dir, "steps"), "utf8").trim().split("\n")
    expect(steps).toEqual(["71-census-freshness", "88-census-generality-fresh", "88-census-generality-fresh", "88-qadi-e2e-fresh", "81-lean-scenarios"].map((step) => `--step --kept ${step} 1`))
    expect(new Set(ran().map(([, token]) => token)).size).toBe(1)
    expect(places(out)).toBe(1)
  })

  it("--long --known runs nothing: it names each long generator that the change asks for and that has no result for this tree (T-P6-794)", () => {
    const cache = { XDG_CACHE_HOME: path.join(dir, "cache"), GITHUB_ACTIONS: "" }
    const step = (name: string) => put(`scripts/check-steps/${name}.mjs`, 'export const inputs = { files: ["packages/front/src"] }\nexport const run = () => 0\n')
    const all = ["71-census-freshness", "88-census-generality-fresh", "88-qadi-e2e-fresh"]
    all.forEach(step)
    git("add", "-A")
    commit("steps")
    expect(start({ env: cache }, "--long", "--known"), "nothing is asked for").toMatchObject({ code: 0 })
    put("packages/front/src/new.ts", "1")
    /** As `run-check.mjs` records a green step. */
    const record = (name: string) => outputOf("node", ["--input-type=module", "-e", `import { openRecord } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/step-record.mjs")).href)}
const file = ${JSON.stringify(path.join(root, "scripts/check-steps", `${name}.mjs`))}
openRecord({ ...(await import(file)), file: ${JSON.stringify(`${name}.mjs`)}, path: file }, { root: ${JSON.stringify(root)} }).settle(true)`], { cwd: root, env: { ...process.env, ...cache } })
    all.slice(1).forEach(record)
    expect(start({ env: cache }, "--long", "--known")).toMatchObject({ code: 1, out: expect.stringContaining("no result for this tree of 71-census-freshness\n") })
    expect(start({ env: { ...cache, GITHUB_ACTIONS: "true" } }, "--long", "--known"), "no preparation helps where no record can be kept").toMatchObject({ code: 1, out: expect.stringContaining("can be kept here, so no preparation helps") })
    record(all[0]!)
    expect(start({ env: cache }, "--long", "--known")).toMatchObject({ code: 0, out: "" })
    put("packages/front/src/new.ts", "2")
    expect(start({ env: cache }, "--long", "--known").out).toContain(`no result for this tree of ${all.join(", ")}`)
    expect(names(), "nothing ran").toEqual([])
  })

  it("--long goes on with what the gate would have to run first when nothing is left to commit, also when no long generator is asked for, and is red with it (T-P6-794)", () => {
    generator("gate", 'if (fs.existsSync("red-gate")) process.exit(1)')
    git("add", "-A")
    commit("the gate")
    git("switch", "-q", "-c", "task")
    put("packages/front/src/new.ts", "")
    expect(start("--long").out).toContain("commit what has moved, and give the same command again")
    expect(names()).not.toContain("gate")
    git("add", "-A")
    commit("1")
    expect(start("--long").code).toBe(0)
    expect(ran().at(-1)!.slice(0, 2), "outside the place in the queue: it takes one of its own").toEqual(["gate", ""])
    put("red-gate", "")
    git("add", "-A")
    commit("2")
    expect(start("--long").code).toBe(1)
    expect(start("--long", "HEAD").code, "no long generator").toBe(1)
  })

  it("--long ends with the first that is red without a new file; without --long they are only named", () => {
    put("packages/front/src/new.ts", "")
    put("red-71-census-freshness", "")
    expect(start("--long")).toMatchObject({ code: 1, out: expect.stringContaining("RED: node scripts/run-check.mjs --step --kept 71-census-freshness") })
    expect(names()).toEqual(["run-check"])
    expect(start().out).toMatch(/the gate makes and compares 71-census-freshness, .*itself; to have that before: node scripts\/run-generators\.mjs --long/)
    expect(names().filter((name) => name === "run-check")).toHaveLength(1)
  })

  it("refuses more than a base, and a base that is none", () => {
    expect(start("a", "b")).toMatchObject({ code: 2, out: expect.stringContaining("usage: node scripts/run-generators.mjs [--long [--known]] [<base>]") })
    expect(start("--check").code).toBe(2)
    expect(start("nowhere").code).toBe(2)
    expect(ran()).toEqual([])
  })

  it("the queue knows it by its words, with a base or without, and nothing else that begins so", () => {
    for (const command of [ALL_GENERATORS, [...ALL_GENERATORS, "main"], ...Object.values(QUEUED_GENERATORS)]) expect(isGenerator(command)).toBe(true)
    for (const command of [[...ALL_GENERATORS, "main", "more"], ["node"], ["node", "scripts/other.mjs"], [...ALL_GENERATORS, "--long", "main"], ["npx", "vitest", "run", "packages/cli"], [...QUEUED_GENERATORS.census, "more"]]) expect(isGenerator(command)).toBe(false)
    expect(insideSlot(["node", "scripts/heavy.mjs", "--kind", "suite", "--train", "--", "node", "a.mjs", "--", "b"])).toEqual(["node", "a.mjs", "--", "b"])
    expect(insideSlot(["node", "a.mjs"])).toEqual(["node", "a.mjs"])
  })
})
