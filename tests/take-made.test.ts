import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { useCompileCache } from "./support/compile-cache.ts"
import { runCommand } from "./support/run-command.mjs"

useCompileCache()

/**
 * T-P6-684: a check-step that makes committed files again and compares is the only run. The real runner, records and command, over a step in a folder of its own that makes
 * the upper case of `input.txt`; by hand `generate.mjs` writes the same, and from another source with `QADI_SRC`, as the census of qadi does.
 */
const STEP = "88-made-again"
const WRITTEN = ".reports/made/census.json"
const LINES = ".reports/made/report.md"

let root: string
beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "take-made-"))
  put("input.txt", "b")
  put(WRITTEN, json("A"))
  put(LINES, "same\nold A\n")
  put("generate.mjs", `import { readFileSync, writeFileSync } from "node:fs"
export const make = (source) => {
  const text = readFileSync(source ?? "input.txt", "utf8").toUpperCase()
  return { "${WRITTEN}": JSON.stringify({ total: 2, list: [{ decl: "first", is: text }, { decl: "second", is: 1 }] }), "${LINES}": "same\\nold " + text + "\\n" }
}
if (import.meta.main) for (const [name, text] of Object.entries(make(process.env.QADI_SRC))) writeFileSync(process.env.QADI_SRC === undefined ? name : "elsewhere-" + name.split("/").at(-1), text)
`)
  put(`scripts/check-steps/${STEP}.mjs`, `import { appendFileSync, readFileSync } from "node:fs"
import { make } from ${JSON.stringify(pathToFileURL(path.join(root, "generate.mjs")).href)}
import { leave, leaveNothing } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/left-files.mjs")).href)}
export const title = "made"
export const inputs = { files: ["input.txt", "generate.mjs", ".reports/made"] }
export function run() {
  appendFileSync("ran.txt", "ran\\n")
  const text = readFileSync("input.txt", "utf8")
  const files = make()
  const old = Object.keys(files).filter((name) => readFileSync(name, "utf8") !== files[name])
  if (text === "broken") return 1
  for (const name of old) leave(process.cwd(), "${STEP}", name, files[name])
  if (text === "lost") leaveNothing(process.cwd(), "${STEP}")
  return old.length === 0 ? 0 : 1
}
`)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const json = (is: string) => JSON.stringify({ total: 2, list: [{ decl: "first", is }, { decl: "second", is: 1 }] })
function put(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
const read = (file: string) => readFileSync(path.join(root, file), "utf8")
const node = (script: string, args: string[], more: Record<string, string> = {}) => {
  const env: NodeJS.ProcessEnv = { ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "", TSL_CHECK_FRESH: "", TSL_PARTIAL_OK: "1", TSL_HEAVY_TOKEN: "", TSL_CHECK_SLOT_HELD: "", TSL_SLOT_DIR: path.join(root, "slots"), TSL_MIN_FREE_GB: "0", TSL_CHECK_STEPS_DIR: path.join(root, "scripts/check-steps"), XDG_CACHE_HOME: path.join(root, "cache"), ...more }
  if (more.QADI_SRC === undefined) delete env.QADI_SRC
  const { code, stdout, stderr } = runCommand("node", [script, ...args], { cwd: root, env })
  return { code, out: stdout + stderr }
}
const check = (more: Record<string, string> = {}) => node(path.resolve("scripts/run-check.mjs"), ["--step", "--kept", STEP], more)
const take = (...names: string[]) => node(path.resolve("scripts/take-made.mjs"), names)
const runs = () => read("ran.txt").split("\n").length - 1

describe("a step that makes committed files again and compares (T-P6-684)", () => {
  it("red for an old file, it names the fields that moved and the command that takes the files", () => {
    const red = check()
    expect(red.code).toBe(1)
    expect(red.out).toContain(`MOVED: ${STEP} makes 2 committed file(s) otherwise`)
    expect(red.out).toContain(`/list/first/is: "A" -> "B"`)
    expect(red.out).toMatch(/- old A\n +\+ old B/)
    expect(red.out).not.toContain("second")
    expect(red.out).toContain(`node scripts/take-made.mjs ${STEP} && git add ${WRITTEN} ${LINES} && git commit`)
    expect(read(WRITTEN)).toBe(json("A"))
    expect(take(STEP).code).toBe(0)
    expect([read(WRITTEN), read(LINES)]).toEqual([json("B"), "same\nold B\n"])
    expect(take(STEP)).toMatchObject({ code: 1, out: expect.stringContaining("has left no files here") })
  })

  it("a file that moved is no comparison: the step runs once more after it was taken, and only its own green run is recorded", () => {
    check()
    take(STEP)
    expect(check()).toMatchObject({ code: 0, out: expect.not.stringContaining("REUSED") })
    expect(runs()).toBe(2)
    expect(check()).toMatchObject({ code: 0, out: expect.stringContaining(`REUSED ${STEP}`) })
    expect(runs()).toBe(2)
    put("input.txt", "c")
    expect(check().code).toBe(1)
  })

  it("the generator by hand records nothing, from another source or not", () => {
    put("other.txt", "a")
    expect(node("generate.mjs", [], { QADI_SRC: "other.txt" }).code).toBe(0)
    expect(existsSync(path.join(root, "cache"))).toBe(false)
    expect(check({ QADI_SRC: "other.txt" })).toMatchObject({ code: 1, out: expect.stringContaining("MOVED") })
    node("generate.mjs", [])
    expect(existsSync(path.join(root, "cache/tslean/check-steps/marks")) || runs() === 1).toBe(true)
    expect(check()).toMatchObject({ code: 0, out: expect.not.stringContaining("REUSED") })
    // Green under one source is no answer for another.
    expect(check({ QADI_SRC: "other.txt" }).out).not.toContain("REUSED")
  })

  it.each(["lost", "broken"])("a step that is red for more than old files offers nothing (%s), and what an earlier run left is gone", (text) => {
    check()
    put("input.txt", text)
    const red = check()
    expect(red.code).toBe(1)
    expect(red.out).not.toContain("MOVED")
    expect(take(STEP).code).toBe(1)
    expect(read(WRITTEN)).toBe(json("A"))
  })

  it("takes the name of a step and no command", () => {
    for (const args of [[], ["--all"], ["../x"], [STEP, "--", "true"]]) expect(take(...args).code).toBe(2)
    expect(existsSync(path.join(root, "cache"))).toBe(false)
  })
})
