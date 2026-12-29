import { spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { afterAll, expect } from "vitest"

/**
 * What the tests of scripts/hand-mutants.mjs (T-P6-392) share: tests/hand-mutants.test.ts, hand-mutants-answers.test.ts and
 * hand-mutants-file.test.ts, one file until T-P6-416. Each test has a small git repository of its own in the temporary directory, with vitest linked into it, and
 * they run side by side.
 */
export const RUNNER = path.resolve(import.meta.dirname, "../../scripts/hand-mutants.mjs")

export const SOURCE = `import { spawn } from "node:child_process"
import { existsSync, writeFileSync } from "node:fs"
export const less = (a: number, b: number): boolean => a < b
export const count = (n: number): number => {
  let i = 0
  while (i < n) i += 1
  return i
}
export const enabled = true
export const setup = (): void => {}
export const setupInside = (): void => {}
export const later = (): void => {}
export const waits = async (): Promise<void> => {}
export const nobodyAsks = "a"
`

export const FILES = {
  ".gitignore": "node_modules\n*.scratch\n",
  "package.json": '{ "type": "module", "imports": { "#size": "./src/one.ts" } }\n',
  "vitest.config.ts": 'export default { test: { include: ["test/*.test.ts"], pool: "threads", isolate: false, globalSetup: ["src/whole.ts"] } }\n',
  "src/one.ts": "export const size = 1\n",
  "src/two.ts": "export const size = 2\n",
  "tsconfig.json": '{ "compilerOptions": { "target": "es2022", "useDefineForClassFields": true } }\n',
  "src/whole.ts": "export const teardown = (): void => {}\n",
  "src/a.ts": SOURCE,
  "src/data.json": '{ "size": 1 }\n',
  "src/M.lean": "def x := 1\n",
  "src/twice.ts": "export const two = [1, 1]\n",
  "src/three.ts": 'export const three = "aaa"\n',
  "test/a.test.ts": `import { beforeAll, describe, expect, it } from "vitest"
import * as a from "../src/a.ts"
beforeAll(() => a.setup())
it.runIf(a.enabled)("compares", () => {
  expect(a.less(1, 2)).toBe(true)
  expect(a.count(3)).toBe(3)
  a.later()
})
it.runIf(a.enabled)("ends", () => a.waits(), 1000)
describe("inside", () => {
  beforeAll(() => a.setupInside())
  it.runIf(a.enabled)("stands", () => {})
})
`,
  "test/fields.test.ts": `import { expect, it } from "vitest"
let assigned = 0
class Base { set x(_: number) { assigned += 1 } }
class Derived extends Base { x = 1 }
it("defines a field", () => {
  new Derived()
  expect(assigned).toBe(0)
})
`,
  "test/data.test.ts": 'import { expect, it } from "vitest"\nimport data from "../src/data.json"\nit("has a size", () => expect(data.size).toBe(1))\n',
  "test/lean.test.ts": 'import { readFileSync } from "node:fs"\nimport { expect, it } from "vitest"\nit("compiles", () => expect(readFileSync("src/M.lean", "utf8")).toBe("def x := 1\\n"))\n',
  "test/imports.test.ts": 'import { expect, it } from "vitest"\nimport { size } from "#size"\nit("is one", () => expect(size).toBe(1))\n',
  "test/snapshot.test.ts": 'import { expect, it } from "vitest"\nimport { nobodyAsks } from "../src/a.ts"\nit("is a", () => { if (nobodyAsks !== "a") expect(nobodyAsks).toMatchSnapshot() })\n',
  "test/dynamic.test.ts": 'import { expect, it } from "vitest"\nit("loads", async () => expect((await import("../src/loaded.ts")).size).toBe(1))\n',
  "src/loaded.ts": 'export * from "./one.ts"\n',
  "test/pair.test.ts": `import { expect, it } from "vitest"
import { less, waits } from "../src/a.ts"
it.concurrent("ends", () => waits(), 1000)
it.concurrent("compares", async () => {
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(less(1, 2)).toBe(true)
})
`,
  // A mutant of `less` leaves something behind that fails every later run.
  "test/leaves.test.ts": `import { existsSync, writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import { less } from "../src/a.ts"
import place from "../src/place.json"
it("finds nothing", () => {
  if (!less(1, 2)) writeFileSync(place.left, "")
  expect(existsSync(place.left)).toBe(false)
})
`,
  "src/place.json": '{ "left": "left.scratch" }\n',
  // Two seconds of processor time in a child process.
  "test/child.test.ts": `import { execFileSync } from "node:child_process"
import { it } from "vitest"
import "../src/one.ts"
it("computes", () => { execFileSync(process.execPath, ["-e", "while (process.cpuUsage().user < 2e6);"]) }, 60_000)
`,
  "test/red.test.ts": 'import { it } from "vitest"\nit("is red", () => { throw new Error("always") })\n',
  // With a mutant in place it says so and waits, so that the runner can be killed or the file edited.
  "test/held.test.ts": `import { existsSync, writeFileSync } from "node:fs"
import { expect, it } from "vitest"
import { less } from "../src/a.ts"
it("waits", async () => {
  if (less(1, 2)) return
  writeFileSync("held.scratch", String(process.pid))
  while (!existsSync("go.scratch")) await new Promise((resolve) => setTimeout(resolve, 50))
  expect.fail("mutant")
}, 600_000)
`,
}

export type Mutant = { readonly id?: string; readonly file: string; readonly old: string; readonly new: string; readonly tests?: readonly string[]; readonly name?: string }

export const HELD: Mutant = { id: "held", file: "src/a.ts", old: "a < b", new: "a > b", tests: ["test/held.test.ts"] }
export const MUTATED = SOURCE.replace("a < b", "a > b")

export const environment = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:VITEST|TEST$|GIT_|HAND_MUTANTS|NODE_V8_COVERAGE)/.test(name))), HAND_MUTANTS_LIMIT: "2" }

export const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export const roots: string[] = []
/** The process groups a test started: every runner, and the tests that stood still in `held`. */
export const groups: number[] = []
/** To be called by each test file: files that share a worker share this module. */
export const useRepositories = (): void => {
  afterAll(() => {
    // What a failed assertion or a timeout left running. A runner that is killed takes its tests with it.
    for (const pid of groups.splice(0)) if (isAlive(pid)) process.kill(-pid, "SIGKILL")
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })
}

export function repository(): string {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "hand-mutants-")))
  roots.push(root)
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  mkdirSync(path.join(root, "node_modules"))
  symlinkSync(path.resolve(import.meta.dirname, "../../node_modules/vitest"), path.join(root, "node_modules/vitest"))
  expect(spawnSync("git", ["init", "-q"], { cwd: root, env: environment, timeout: 60_000, killSignal: "SIGKILL" }).status).toBe(0)
  return root
}

export const source = (root: string): string => readFileSync(path.join(root, "src/a.ts"), "utf8")
export const records = (root: string): string[] => (existsSync(path.join(root, ".git/hand-mutants")) ? readdirSync(path.join(root, ".git/hand-mutants")) : [])

export function start(root: string, mutants: readonly Mutant[], tests: readonly string[] = ["test/a.test.ts"], through: readonly string[] = []) {
  const list = path.join(root, "list.scratch")
  writeFileSync(list, JSON.stringify({ tests, mutants }))
  return startOn(root, list, through)
}

/** The queue is one of its own: a landing that waits in the real one would stop these runs. */
export const queueOf = (root: string): string => path.join(root, ".git/slots")

export function startOn(root: string, list: string, through: readonly string[] = []) {
  const [command, ...rest] = [...through, process.execPath, RUNNER]
  const child = spawn(command as string, [...rest, list], { cwd: root, env: { ...environment, TSL_SLOT_DIR: queueOf(root) }, detached: true })
  groups.push(child.pid as number)
  let output = ""
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (output += text))
  const ended = new Promise<{ code: number | null; output: string }>((resolve) => child.on("close", (code) => resolve({ code, output })))
  return { pid: child.pid as number, ended }
}

export const run = (...args: Parameters<typeof start>) => start(...args).ended

export async function until(what: string, holds: () => boolean): Promise<void> {
  for (let i = 0; !holds(); i++) {
    if (i > 1200) throw new Error(`not in a minute: ${what}`)
    await sleep(50)
  }
}

/** A run that stands still with its mutant in place, and the process of its tests. */
export async function held(root: string, more: readonly Mutant[] = []) {
  const run = start(root, [HELD, ...more])
  const scratch = path.join(root, "held.scratch")
  await until("the tests see the mutant", () => existsSync(scratch) && readFileSync(scratch, "utf8") !== "")
  expect(source(root)).toBe(MUTATED)
  const tests = Number(readFileSync(scratch, "utf8"))
  groups.push(tests)
  return { ...run, tests }
}

export const guardOf = (runner: number): number => {
  const line = spawnSync("ps", ["-A", "-o", "pid=,ppid=,args="], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).stdout.split("\n").find((text) => Number(text.trim().split(/\s+/)[1]) === runner && text.includes("--guard"))
  return Number(line?.trim().split(/\s+/)[0])
}

export type Row = readonly [Mutant, "KILLED" | "SURVIVED" | "ERROR", string]

export const a = (id: string, old: string, text: string, ...tests: readonly string[]): Mutant => ({ id, file: "src/a.ts", old, new: text, ...(tests.length > 0 ? { tests } : {}) })
export const later = (id: string, body: string): Mutant => a(id, "later = (): void => {}", `later = (): void => { ${body} }`)
export const waits = (id: string, body: string, ...tests: readonly string[]): Mutant => a(id, "waits = async (): Promise<void> => {}", `waits = async (): Promise<void> => { ${body} }`, ...tests)
export const never = "await new Promise(() => {})"

/** Runs the rows in a repository and compares every answer. */
export async function answers(root: string, rows: readonly Row[]) {
  const { code, output } = await run(root, rows.map(([mutant]) => mutant))
  const lines = output.split("\n")
  for (const [mutant, state, why] of rows) {
    const line = lines.find((text) => text.includes(`  ${mutant.id}  `))
    expect(line, output).toMatch(new RegExp(`^${state} `))
    expect(line).toContain(why)
  }
  const count = (state: string) => rows.filter((row) => row[1] === state).length
  expect(output).toContain(`${rows.length} mutants, ${count("KILLED")} killed, ${count("SURVIVED")} survived, ${count("ERROR")} errors; green before and after, the worktree is unchanged`)
  expect(output.includes("may be no kill: run that mutant alone")).toBe(count("KILLED") > 0)
  expect(code).toBe(count("ERROR") > 0 ? 2 : count("SURVIVED") > 0 ? 1 : 0)
  expect(source(root)).toBe(SOURCE)
  expect(records(root)).toEqual([])
  return output
}
