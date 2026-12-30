import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { openRecord } from "../scripts/lib/step-record.mjs"
import { useCompileCache } from "./support/compile-cache.ts"
import { runCommand } from "./support/run-command.mjs"

useCompileCache()

/**
 * T-P6-684: the run of a generator counts for the check-step that compares what it writes. The real script and the real records, over a step of the name of
 * the generality census in a folder of its own, whose generator is given in each row.
 */
const STEP = "88-census-generality-fresh"
const WRITTEN = ".reports/tsl/census/generality"

let root: string
let env: Record<string, string>
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "keep-made-"))
  env = { XDG_CACHE_HOME: path.join(root, "cache") }
  put("input.txt", "1")
  put(`${WRITTEN}/census.json`, "old")
  step(`{ files: ["input.txt", "${WRITTEN}"] }`)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function put(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
let inputs: { files: string[] }
function step(text: string): void {
  inputs = { files: ["input.txt", WRITTEN] }
  put(`scripts/check-steps/${STEP}.mjs`, `export const inputs = ${text}\n`)
}
const variables = () => ({ ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "", TSL_CHECK_FRESH: "", ...env })
const script = `import ${JSON.stringify(pathToFileURL(path.resolve("scripts/keep-made.mjs")).href)}`
const keep = (...args: string[]) => {
  put("keep.mjs", script)
  const { code, stdout, stderr } = runCommand("node", ["keep.mjs", ...args], { cwd: root, env: variables() })
  return { code, out: stdout + stderr }
}
/** Runs `code` as the generator. */
const make = (code: string) => keep(STEP, "--", "node", "-e", code)
const WRITES = `fs.writeFileSync("${WRITTEN}/census.json", "new")`
/** Would the check take a record now? */
const taken = () => openRecord({ file: `${STEP}.mjs`, path: path.join(root, `scripts/check-steps/${STEP}.mjs`), inputs }, { root, env: variables() }).reused !== null

describe("keep-made.mjs", () => {
  it("after a green generator the step is recorded for what was written, and for nothing else", () => {
    expect(make(WRITES)).toMatchObject({ code: 0, out: expect.stringContaining(`${STEP} counts as green for what was written`) })
    expect(taken()).toBe(true)
    put("input.txt", "2")
    expect(taken()).toBe(false)
    put("input.txt", "1")
    put(`${WRITTEN}/census.json`, "edited by hand")
    expect(taken()).toBe(false)
    put(`${WRITTEN}/census.json`, "new")
    put(`${WRITTEN}/more.json`, "")
    expect(taken()).toBe(false)
  })

  it.each([
    ["a red one", `${WRITES}; process.exit(7)`, 7],
    ["one that is ended", `${WRITES}; process.kill(process.pid, "SIGKILL")`, 1],
    ["one during which another input changed", `${WRITES}; fs.writeFileSync("input.txt", "2")`, 0],
  ])("%s leaves no record, and its end is that of the command", (_, code, exit) => {
    expect(make(code).code).toBe(exit)
    expect(existsSync(path.join(root, "cache")) ? readdirSync(path.join(root, "cache"), { recursive: true }).filter((name) => String(name).endsWith(".json")) : []).toEqual([])
    expect(taken()).toBe(false)
  })

  it("a red run of the step after its start stands against the record", () => {
    // The generator writes nothing new, so the step can run on the same inputs beside it.
    const lib = JSON.stringify(pathToFileURL(path.resolve("scripts/lib/step-record.mjs")).href)
    put("red.mjs", `import { openRecord } from ${lib}
openRecord({ file: "${STEP}.mjs", path: ${JSON.stringify(path.join(root, `scripts/check-steps/${STEP}.mjs`))}, inputs: ${JSON.stringify(inputs)} }, { root: process.cwd() }).settle(false)
`)
    expect(keep(STEP, "--", "node", "red.mjs").code).toBe(0)
    expect(taken()).toBe(false)
  })

  it("inputs that cannot be read are said, and the generator runs all the same", () => {
    step(`() => { throw new Error("no qadi here") }`)
    expect(make(WRITES)).toMatchObject({ code: 0, out: expect.stringContaining(`${STEP} will not be recorded: no qadi here`) })
    expect(existsSync(path.join(root, "cache"))).toBe(false)
  })

  it("refuses a step that no generator is recorded for, and a call without a command", () => {
    for (const args of [[], [STEP], [STEP, "--"], ["72-tsir-goldens", "--", "node", "-e", ""]]) expect(keep(...args).code).toBe(2)
    expect(make("process.exit(0)").code).toBe(0)
  })
})
