import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { insideSlot, MAKERS } from "../scripts/lib/gate-rules.mjs"
import { ALL_GENERATORS, isGenerator, keptFor, QUEUED_GENERATORS, unkept } from "../scripts/lib/generators.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

useCompileCache()

/** T-P6-670: the real command, queue and table in a repository of its own, whose generators are stand-ins that write down that they ran, and in which place. */

const GOLDENS = "gen-tsir-goldens"
const CORPUS = "gen-corpus-lean"
const LOOPS = "gen-loop-examples"
const TSIR = "record-tsir"
/** Those that run once for a change of the pipeline, in the order of the table (T-P6-684). */
const ONCE = ["gen-unsupported-features", "tsl-census", "tsl-census", "tsl-census"]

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
    const script = unkept(insideSlot(maker.run)).command.find((word: string) => word.startsWith("scripts/"))
    if (script !== undefined) generator(path.basename(script, ".mjs"))
  }
  put("scripts/keep-made.mjs", `import { spawnSync } from "node:child_process"
const [, , step, , command, ...args] = process.argv
if (step.startsWith("--")) process.exit(2)
process.exit(spawnSync(command, args, { stdio: "inherit" }).status ?? 1)
`)
  // The digest is made by the command line of the project.
  mkdirSync(path.join(dir, "bin"))
  writeFileSync(path.join(dir, "bin/pnpm"), `#!/bin/sh\necho "digest $TSL_HEAVY_TOKEN" >> "${dir}/log"\n`)
  chmodSync(path.join(dir, "bin/pnpm"), 0o755)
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
function start(...args: string[]) {
  const { code, stdout, stderr } = runCommand("node", ["scripts/run-generators.mjs", ...args], {
    cwd: root,
    env: { ...process.env, PATH: `${path.join(dir, "bin")}:${process.env.PATH}`, TSL_SLOT_DIR: slots, TSL_CHECK_SLOT_HELD: "", TSL_HEAVY_TOKEN: "", TSL_HEAVY_MAX_LOAD: "1000000", TSL_HEAVY_SETTLE_MS: "0", TSL_HEAVY_POLL_MS: "50", TSL_HEAVY_NO_SCOPE: "1" },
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
    expect(names()).toEqual([GOLDENS, LOOPS, TSIR, ...ONCE])
    expect(new Set(ran().map(([, token]) => token)).size).toBe(1)
    expect(ran()[0]![1]).toMatch(/./)
    expect(ran()[0]![2]).toBe("[true]")
    expect(places(out)).toBe(1)
    expect(readdirSync(slots).filter((name) => name.startsWith("slot-"))).toEqual([])
  })

  it("one that is asked for only by what another wrote runs too", () => {
    generator(CORPUS, 'fs.mkdirSync("lean/TsLeanCorpus", { recursive: true }); fs.writeFileSync("lean/TsLeanCorpus/Shapes.lean", "")')
    git("add", "-A")
    commit("1")
    put("fixtures/golden/tsir/a.json", "")
    expect(start().code).toBe(0)
    expect(names()).toEqual([GOLDENS, CORPUS, "gen-lean-tokens", "digest", "tsl-census", "lean-scenarios"])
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

  it("refuses more than a base, and a base that is none", () => {
    expect(start("a", "b")).toMatchObject({ code: 2, out: expect.stringContaining("usage: node scripts/run-generators.mjs [<base>]") })
    expect(start("--check").code).toBe(2)
    expect(start("nowhere").code).toBe(2)
    expect(ran()).toEqual([])
  })

  it("the queue knows it by its words, with a base or without, and nothing else that begins so", () => {
    for (const command of [ALL_GENERATORS, [...ALL_GENERATORS, "main"], ...Object.values(QUEUED_GENERATORS), keptFor("88-qadi-e2e-fresh")]) expect(isGenerator(command)).toBe(true)
    for (const command of [[...ALL_GENERATORS, "main", "more"], ["node"], ["node", "scripts/other.mjs"], ["node", "scripts/keep-made.mjs", "88-qadi-e2e-fresh", "--", "node", "scripts/other.mjs"], ["npx", "vitest", "run", "packages/cli"], [...QUEUED_GENERATORS.census, "more"]]) expect(isGenerator(command)).toBe(false)
    expect(insideSlot(["node", "scripts/heavy.mjs", "--kind", "suite", "--train", "--", "node", "a.mjs", "--", "b"])).toEqual(["node", "a.mjs", "--", "b"])
    expect(insideSlot(["node", "a.mjs"])).toEqual(["node", "a.mjs"])
  })
})
