import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { withApi } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-389: `withApi` starts the checker with `GOGC=250` unless the caller has set `GOGC`, and leaves the environment of
 * this process as it was. The checker's own environment is read from `/proc`, so those rows run on Linux only; the rows
 * about this process run everywhere. Nothing is replaced by a double: a TypeScript release that starts the checker later
 * than its constructor fails here. */

const env: Record<string, string | undefined> = process.env
/** Linux, where `/proc` names the children of a thread and the environment of a process. */
const HAS_PROC = (() => {
  try {
    return readdirSync("/proc/self/task").length > 0
  } catch {
    return false
  }
})()
let dir = ""
let before: string | undefined

beforeEach(() => {
  before = env.GOGC
  dir = mkdtempSync(join(tmpdir(), "tslean-checker-memory-"))
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: ["index.ts"] }))
  writeFileSync(join(dir, "index.ts"), "export const x = 1\n")
})

afterEach(() => {
  set(before)
  rmSync(dir, { recursive: true, force: true })
})

function set(value: string | undefined): void {
  if (value === undefined) delete env.GOGC
  else env.GOGC = value
}

/** The `GOGC` entries in the environment of the checker started for `dir` (its command line names the directory). */
function checkerSettings(): ReadonlyArray<string> {
  const pids = readdirSync("/proc/self/task").flatMap((task) => readFileSync(`/proc/self/task/${task}/children`, "utf8").split(" ").filter((pid) => pid !== ""))
  const checkers = pids.filter((pid) => readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").includes(dir))
  expect(checkers).toHaveLength(1)
  return readFileSync(`/proc/${checkers[0]}/environ`, "utf8").split("\0").filter((entry) => entry.startsWith("GOGC="))
}

/** Start a checker for `dir`, open its project (so the checker runs and has answered), and read `look` while it lives. */
const whileOpen = <A>(look: () => A): A =>
  withApi(dir, (session) => {
    expect(session.openProject(join(dir, "tsconfig.json"))?.rootFiles).toHaveLength(1)
    return look()
  })

const callers = [
  { name: "not set", value: undefined, checker: "GOGC=250" },
  { name: "a number", value: "150", checker: "GOGC=150" },
  { name: "off", value: "off", checker: "GOGC=off" },
  { name: "empty, which Go reads as its default", value: "", checker: "GOGC=" },
] as const

describe("the memory setting of the checker (T-P6-389)", () => {
  for (const { name, value, checker } of callers) {
    it.runIf(HAS_PROC)(`GOGC of the caller ${name}: the checker runs with ${checker}`, () => {
      set(value)
      expect(whileOpen(checkerSettings)).toEqual([checker])
    })

    it(`GOGC of the caller ${name}: this process keeps its environment, during and after the session`, () => {
      set(value)
      const expected = { ...env }
      expect(whileOpen(() => ({ ...env }))).toEqual(expected)
      expect({ ...env }).toEqual(expected)
      expect("GOGC" in env).toBe(value !== undefined)
    })

    it(`GOGC of the caller ${name}: this process keeps its environment when the checker does not start`, () => {
      set(value)
      const expected = { ...env }
      // No process takes an argument with a NUL byte: the start itself throws.
      expect(() => withApi("no\0directory", () => "started")).toThrow(/null bytes/)
      expect({ ...env }).toEqual(expected)
      expect("GOGC" in env).toBe(value !== undefined)
    })
  }
})
