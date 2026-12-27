import { spawn, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { afterAll, describe, expect, it } from "vitest"

/**
 * scripts/hand-mutants.mjs (T-P6-392): what it answers for each kind of mutant, and that the file comes back on every end. Each
 * test has a small git repository of its own in the temporary directory, with vitest linked into it, and
 * they run side by side.
 */
const RUNNER = path.resolve(import.meta.dirname, "../scripts/hand-mutants.mjs")

const SOURCE = `import { spawn } from "node:child_process"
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

const FILES = {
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

type Mutant = { readonly id?: string; readonly file: string; readonly old: string; readonly new: string; readonly tests?: readonly string[]; readonly name?: string }

const HELD: Mutant = { id: "held", file: "src/a.ts", old: "a < b", new: "a > b", tests: ["test/held.test.ts"] }
const MUTATED = SOURCE.replace("a < b", "a > b")

const environment = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:VITEST|TEST$|GIT_|HAND_MUTANTS|NODE_V8_COVERAGE)/.test(name))), HAND_MUTANTS_LIMIT: "2" }

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

const roots: string[] = []
/** The process groups a test started: every runner, and the tests that stood still in `held`. */
const groups: number[] = []
afterAll(() => {
  // What a failed assertion or a timeout left running. A runner that is killed takes its tests with it.
  for (const pid of groups) if (isAlive(pid)) process.kill(-pid, "SIGKILL")
  for (const root of roots) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

function repository(): string {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "hand-mutants-")))
  roots.push(root)
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  mkdirSync(path.join(root, "node_modules"))
  symlinkSync(path.resolve(import.meta.dirname, "../node_modules/vitest"), path.join(root, "node_modules/vitest"))
  expect(spawnSync("git", ["init", "-q"], { cwd: root, env: environment }).status).toBe(0)
  return root
}

const source = (root: string): string => readFileSync(path.join(root, "src/a.ts"), "utf8")
const records = (root: string): string[] => (existsSync(path.join(root, ".git/hand-mutants")) ? readdirSync(path.join(root, ".git/hand-mutants")) : [])

function start(root: string, mutants: readonly Mutant[], tests: readonly string[] = ["test/a.test.ts"], through: readonly string[] = []) {
  const list = path.join(root, "list.scratch")
  writeFileSync(list, JSON.stringify({ tests, mutants }))
  const [command, ...rest] = [...through, process.execPath, RUNNER]
  const child = spawn(command as string, [...rest, list], { cwd: root, env: environment, detached: true })
  groups.push(child.pid as number)
  let output = ""
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (output += text))
  const ended = new Promise<{ code: number | null; output: string }>((resolve) => child.on("close", (code) => resolve({ code, output })))
  return { pid: child.pid as number, ended }
}

const run = (...args: Parameters<typeof start>) => start(...args).ended

async function until(what: string, holds: () => boolean): Promise<void> {
  for (let i = 0; !holds(); i++) {
    if (i > 1200) throw new Error(`not in a minute: ${what}`)
    await sleep(50)
  }
}

/** A run that stands still with its mutant in place, and the process of its tests. */
async function held(root: string, more: readonly Mutant[] = []) {
  const run = start(root, [HELD, ...more])
  const scratch = path.join(root, "held.scratch")
  await until("the tests see the mutant", () => existsSync(scratch) && readFileSync(scratch, "utf8") !== "")
  expect(source(root)).toBe(MUTATED)
  const tests = Number(readFileSync(scratch, "utf8"))
  groups.push(tests)
  return { ...run, tests }
}

const guardOf = (runner: number): number => {
  const line = spawnSync("ps", ["-A", "-o", "pid=,ppid=,args="], { encoding: "utf8" }).stdout.split("\n").find((text) => Number(text.trim().split(/\s+/)[1]) === runner && text.includes("--guard"))
  return Number(line?.trim().split(/\s+/)[0])
}

type Row = readonly [Mutant, "KILLED" | "SURVIVED" | "ERROR", string]

const a = (id: string, old: string, text: string, ...tests: readonly string[]): Mutant => ({ id, file: "src/a.ts", old, new: text, ...(tests.length > 0 ? { tests } : {}) })
const later = (id: string, body: string): Mutant => a(id, "later = (): void => {}", `later = (): void => { ${body} }`)
const waits = (id: string, body: string, ...tests: readonly string[]): Mutant => a(id, "waits = async (): Promise<void> => {}", `waits = async (): Promise<void> => { ${body} }`, ...tests)
const never = "await new Promise(() => {})"

const TABLES: ReadonlyArray<readonly [string, readonly Row[]]> = [
  ["a failure of the code is a kill", [
    [a("assertion", "a < b", "a > b"), "KILLED", "compares: expected false to be true"],
    [a("hook", "setup = (): void => {}", 'setup = (): void => { throw new Error("in the hook") }'), "KILLED", "in the hook"],
    [a("hook inside", "setupInside = (): void => {}", 'setupInside = (): void => { throw new Error("in the hook inside") }'), "KILLED", "a hook of inside: in the hook inside"],
    [later("escaped", 'void Promise.reject(new Error("nobody waits"))'), "KILLED", "an error outside the tests: nobody waits"],
    [a("endless", "i += 1", "i += 0"), "KILLED", "the tests do not end"],
    [a("equal", "a < b", "a <= b"), "SURVIVED", "3 tests passed"],
  ]],
  ["a file that is no TypeScript", [
    [{ id: "json", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }, "KILLED", "has a size"],
    [{ id: "dollar", file: "src/data.json", old: "1", new: '"$&"', tests: ["test/data.test.ts"] }, "KILLED", "expected '$&' to be 1"],
    [{ id: "not parsed", file: "src/M.lean", old: "def x", new: "def def x", tests: ["test/lean.test.ts"] }, "KILLED", ".lean is not parsed here: check that the mutant compiles"],
    [{ id: "tsconfig", file: "tsconfig.json", old: "true", new: "false", tests: ["test/fields.test.ts"] }, "KILLED", "defines a field"],
    [{ id: "package", file: "package.json", old: "one", new: "two", tests: ["test/imports.test.ts"] }, "KILLED", "expected 2 to be 1"],
  ]],
  ["a mutant that is not there", [
    [a("not there", "a << b", "a"), "ERROR", "does not apply: the old text is not in the file"],
    [{ id: "twice", file: "src/twice.ts", old: "1", new: "2" }, "ERROR", "the old text is 2 times in the file"],
    [{ id: "over itself", file: "src/three.ts", old: "aa", new: "b" }, "ERROR", "the old text is 2 times in the file"],
    [a("same", "a < b", "a < b"), "ERROR", "does not change the file"],
    [a("no syntax", "a < b", "a < < b"), "ERROR", "does not parse"],
    [{ id: "no json", file: "src/data.json", old: "1", new: "1,", tests: ["test/data.test.ts"] }, "ERROR", "does not parse"],
    [{ id: "no file", file: "src/b.ts", old: "1", new: "2" }, "ERROR", "there is no file src/b.ts"],
    [{ id: "outside", file: "../b.ts", old: "1", new: "2" }, "ERROR", "there is no file ../b.ts"],
    [{ id: "link", file: "src/link.ts", old: "1", new: "2" }, "ERROR", "src/link.ts is no file of this worktree"],
    [{ id: "installed", file: "node_modules/own.js", old: "1", new: "2" }, "ERROR", "node_modules/own.js is no file of this worktree"],
    [{ id: "latin", file: "src/latin.ts", old: "1", new: "2" }, "ERROR", "src/latin.ts is not a text in UTF-8"],
  ]],
  ["no test ran to its end", [
    [{ id: "after the tests", file: "src/whole.ts", old: "=> {}", new: '=> { throw new Error("in the teardown") }' }, "ERROR", "after green tests"],
    [a("no test left", "enabled = true", "enabled = false"), "ERROR", "no test ran"],
    [a("no test left and an error", "enabled = true", 'enabled = false\nvoid Promise.reject(new Error("nobody waits"))'), "ERROR", "no test ran: an error outside the tests: nobody waits"],
    [a("does not load", 'nobodyAsks = "a"', 'nobodyAsks = "a"\nthrow new Error("at the top")'), "ERROR", "a test file does not load"],
    [later("process gone", 'process.kill(process.pid, "SIGKILL")'), "ERROR", "the test process died: SIGKILL"],
    [later("disk full", 'throw Object.assign(new Error("no space"), { code: "ENOSPC" })'), "ERROR", "the machine refused: "],
  ]],
  ["a module that a test imports", [
    [{ id: "gone", file: "src/loaded.ts", old: "./one.ts", new: "./gone.ts", tests: ["test/dynamic.test.ts"] }, "ERROR", "a module does not load: "],
    [{ id: "no package", file: "src/loaded.ts", old: "./one.ts", new: "nobody", tests: ["test/dynamic.test.ts"] }, "ERROR", "a module does not load: "],
    [{ id: "throws", file: "src/loaded.ts", old: "\n", new: '\nthrow new Error("at the top")\n', tests: ["test/dynamic.test.ts"] }, "KILLED", "loads: at the top"],
  ]],
  ["a timeout", [
    [waits("always late", never), "ERROR", "not answered, the tests timed out: "],
    [waits("late once", `if (!existsSync("late.scratch")) { writeFileSync("late.scratch", ""); ${never} }`), "SURVIVED", "3 tests passed"],
    [{ ...waits("late beside a failure", never, "test/pair.test.ts"), old: SOURCE.slice(SOURCE.indexOf("a < b"), SOURCE.indexOf("export const nobodyAsks")), new: SOURCE.slice(SOURCE.indexOf("a < b"), SOURCE.indexOf("export const nobodyAsks")).replace("a < b", "a > b").replace("Promise<void> => {}", `Promise<void> => { ${never} }`) }, "KILLED", "compares: expected false to be true"],
  ]],
]

/** Runs the rows in a repository and compares every answer. */
async function answers(root: string, rows: readonly Row[]) {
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

describe.concurrent("hand-mutants: the answers", { timeout: 120_000 }, () => {
  it.each(TABLES)("%s", async (_, rows) => {
    const root = repository()
    symlinkSync(path.join(repository(), "src/twice.ts"), path.join(root, "src/link.ts"))
    writeFileSync(path.join(root, "node_modules/own.js"), "export default 1\n")
    writeFileSync(path.join(root, "src/latin.ts"), Buffer.from("// \xe9\nexport default 1\n", "latin1"))
    await answers(root, rows)
  })

  it.each(["threads", "forks", "vmThreads", "vmForks"])("a worker of the pool %s that dies is an error, also beside green tests", async (pool) => {
    const root = repository()
    writeFileSync(path.join(root, "vitest.config.ts"), FILES["vitest.config.ts"].replace("threads", pool))
    await answers(root, [[{ ...later("gone", "(process as any).reallyExit(4)"), tests: ["test/a.test.ts", "test/data.test.ts"] }, "ERROR", "a worker of the tests died: "]])
  })

  it("a new snapshot is not written", async () => {
    await answers(repository(), [[a("snapshot", 'nobodyAsks = "a"', 'nobodyAsks = "b"', "test/snapshot.test.ts"), "KILLED", "Snapshot"]])
  })

  it("gives a mutant ten times the processor time of the run without one, child processes counted", async () => {
    const root = repository()
    const output = await answers(root, [[{ id: "comment", file: "src/one.ts", old: "1", new: "1 // one", tests: ["test/child.test.ts"] }, "SURVIVED", "1 test passed"]])
    const [, used, bound] = /, (\d+) s of processor time; a mutant gets (\d+) s/.exec(output) ?? []
    expect(Number(used)).toBeGreaterThanOrEqual(2)
    expect(Number(bound)).toBeGreaterThanOrEqual(20)
    expect(Math.abs(Number(bound) - 10 * Number(used))).toBeLessThanOrEqual(5)
  })

  it("ends what the tests left running", async () => {
    const root = repository()
    await answers(root, [[later("leaves a process", 'const child = spawn("sleep", ["600"], { stdio: "ignore" }); child.unref(); writeFileSync("child.scratch", String(child.pid))'), "SURVIVED", "3 tests passed"]])
    const child = Number(readFileSync(path.join(root, "child.scratch"), "utf8"))
    expect(child).toBeGreaterThan(1)
    await until("the process is gone", () => !isAlive(child))
  })

  it("stops at once when a mutant left an ignored file that fails the tests", async () => {
    const root = repository()
    const { code, output } = await run(root, [
      { id: "before", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] },
      { ...HELD, id: "leaves", tests: ["test/leaves.test.ts"] },
      { ...a("harmless", 'nobodyAsks = "a"', 'nobodyAsks = "b"'), tests: ["test/leaves.test.ts"] },
    ])
    expect(output).toContain("the tests are not green any more without a mutant: test/leaves.test.ts > finds nothing: ")
    expect(output).toContain("The run of leaves changed files git ignores: left.scratch. These kills do not count, their tests were not green again after them: before, leaves\n")
    expect(output).not.toContain("harmless")
    expect(code).toBe(2)
    expect(source(root)).toBe(SOURCE)
  })

  it("names the kills that do not count when the tests are red at the end", async () => {
    const root = repository()
    // A place that neither of the two looks at the files sees.
    writeFileSync(path.join(root, "src/place.json"), '{ "left": ".git/left" }\n')
    const { code, output } = await run(root, [
      { id: "survivor", file: "src/place.json", old: "{ ", new: "{", tests: ["test/leaves.test.ts"] },
      { ...HELD, id: "leaves", tests: ["test/leaves.test.ts"] },
      { ...a("harmless", 'nobodyAsks = "a"', 'nobodyAsks = "b"'), tests: ["test/leaves.test.ts"] },
      { id: "other tests", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] },
    ])
    expect(output).toMatch(/^KILLED {2}harmless /m)
    expect(output).toContain("the tests are not green any more without a mutant: test/leaves.test.ts > finds nothing: ")
    expect(output).toContain("These kills do not count, their tests were not green again after them: leaves, harmless\n")
    expect(code).toBe(2)
  })

  it("reports ignored files the tests left, when the tests stay green", async () => {
    const root = repository()
    const output = await answers(root, [[later("writes", 'writeFileSync("more.scratch", ""); throw new Error("x")'), "KILLED", "x"]])
    expect(output).toContain("hand-mutants: the tests created or changed files git ignores: more.scratch\n")
  })

  it("exits 1 for a survivor and 0 when every mutant is killed; `name` chooses the tests", async () => {
    const root = repository()
    const killed: Mutant = { id: "x", file: "src/a.ts", old: "a < b", new: "a > b" }
    const both = await run(root, [killed, { ...killed, id: "y", name: "ends" }])
    expect(both.output).toMatch(/^KILLED {2}x .*\nSURVIVED {2}y .* 1 test passed\n/m)
    expect(both.code).toBe(1)
    expect((await run(root, [killed])).code).toBe(0)
  })

  it("does not start with tests that are red, that do not exist or of which none runs", async () => {
    const root = repository()
    const mutant: Mutant = { file: "src/a.ts", old: "a < b", new: "a > b" }
    for (const [more, why] of [
      [{ tests: ["test/red.test.ts"] }, "the tests are not green without a mutant: test/red.test.ts > is red: always"],
      [{ name: "no such test" }, "the tests are not green without a mutant: no test ran"],
      [{ tests: ["test/a.test.ts", "test/none.test.ts"] }, "not a test file of vitest: test/none.test.ts"],
    ] as const) {
      const { code, output } = await run(root, [{ ...mutant, ...more }])
      expect(output).toContain(why)
      expect(output).not.toContain("KILLED")
      expect(code).toBe(2)
    }
    expect(source(root)).toBe(SOURCE)
  })

  it("says with --help what the list holds", () => {
    const { status, stdout } = spawnSync(process.execPath, [RUNNER, "--help"], { encoding: "utf8" })
    expect(status).toBe(0)
    for (const text of ['"mutants": [', '"old": "a < b"', "SURVIVED: ", "Two limits: ", "Exit 0: "]) expect(stdout).toContain(text)
    expect(stdout).not.toContain("import ")
  })

  it("refuses a list it does not understand", async () => {
    const root = repository()
    for (const [mutants, why] of [
      [[], "the list has no mutants"],
      [[{ file: "src/a.ts", old: "a < b", replacement: "a > b" }], 'unknown field "replacement"'],
      [[{ file: "src/a.ts", old: "", new: "a" }], '"old" is empty'],
    ] as ReadonlyArray<readonly [readonly Mutant[], string]>) {
      const { code, output } = await run(root, mutants)
      expect(output).toContain(why)
      expect(code).toBe(2)
    }
  })

  it("does not call the tree unchanged when a test wrote into it", async () => {
    const root = repository()
    const { code, output } = await run(root, [{ file: "src/a.ts", old: "later = (): void => {}", new: 'later = (): void => { writeFileSync("left.txt", "") }' }])
    expect(output).toContain("the worktree is not what it was at the start, by a test or by somebody else: left.txt")
    expect(code).toBe(2)
  })
})

describe.concurrent("hand-mutants: the file comes back", { timeout: 120_000 }, () => {
  it.each([
    ["the runner", 1],
    ["its whole process group", -1],
  ] as const)("after SIGKILL to %s in the middle of a run, and the tests are stopped", async (_, group) => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    process.kill(group * pid, "SIGKILL")
    await ended
    await until("the file is back", () => source(root) === SOURCE && records(root).length === 0)
    await until("the tests are stopped", () => !isAlive(tests))
  })

  it.each(["SIGTERM", "SIGINT", "SIGHUP"] as const)("after %s, before the runner itself is gone", async (signal) => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    process.kill(guardOf(pid), "SIGKILL")
    process.kill(pid, signal)
    await ended
    expect(source(root)).toBe(SOURCE)
    expect(records(root)).toEqual([])
    await until("the tests are stopped", () => !isAlive(tests))
  })

  it("at the next run, when the runner and its guard were both killed", async () => {
    const root = repository()
    const { pid, tests, ended } = await held(root)
    process.kill(guardOf(pid), "SIGKILL")
    process.kill(pid, "SIGKILL")
    process.kill(-tests, "SIGKILL")
    await ended
    expect(source(root)).toBe(MUTATED)
    const { code, output } = await run(root, [{ file: "src/a.ts", old: "a < b", new: "a > b" }])
    expect(output).toContain("1 killed")
    expect(code).toBe(0)
    expect(source(root)).toBe(SOURCE)
    expect(records(root)).toEqual([])
  })

  it("also when the process id of the killed runner belongs to another process now", async () => {
    const root = repository()
    const record = path.join(root, ".git/hand-mutants", `${process.pid} at another time`)
    mkdirSync(record, { recursive: true })
    writeFileSync(path.join(record, "original"), SOURCE)
    for (const file of [path.join(record, "mutant"), path.join(root, "src/a.ts")]) writeFileSync(file, MUTATED)
    writeFileSync(path.join(record, "target"), path.join(root, "src/a.ts"))
    await answers(root, [[{ id: "x", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }, "KILLED", "has a size"]])
  })

  it("newer than the mutant, whose mode is that of the file", async () => {
    const root = repository()
    const file = path.join(root, "src/a.ts")
    chmodSync(file, 0o755)
    utimesSync(file, 1, 1)
    const { ended } = await held(root)
    const mutant = statSync(file)
    expect(mutant.mode & 0o777).toBe(0o755)
    writeFileSync(path.join(root, "go.scratch"), "")
    await ended
    expect(source(root)).toBe(SOURCE)
    expect(statSync(file).mode & 0o777).toBe(0o755)
    expect(statSync(file).mtimeMs).toBeGreaterThanOrEqual(mutant.mtimeMs)
  })

  it("or never went away when the mutant cannot be written, as on a full disk", async () => {
    const root = repository()
    const text = `1${"x".repeat(12 << 20)}`
    writeFileSync(path.join(root, "src/large.txt"), text)
    // The shell bounds the size of a file: the write fails in the middle.
    const limited = 'trap "" XFSZ; ulimit -f 16384; exec "$@"'
    const { code, output } = await run(root, [{ id: "large", file: "src/large.txt", old: "1", new: "2".repeat(6 << 20) }], undefined, ["bash", "-c", limited, "bash"])
    expect(output).toContain("large was not put in place, src/large.txt is as it was: EFBIG")
    expect(code).toBe(2)
    expect(readFileSync(path.join(root, "src/large.txt"), "utf8") === text).toBe(true)
    expect(records(root)).toEqual([])
  })

  it("refuses a second run in the same worktree, which leaves the first alone", async () => {
    const root = repository()
    const { pid, ended } = await held(root)
    const second = await run(root, [{ file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }])
    expect(second.output).toContain(`another run (pid ${pid}) is changing files in this worktree`)
    expect(second.code).toBe(2)
    expect(source(root)).toBe(MUTATED)
    writeFileSync(path.join(root, "go.scratch"), "")
    expect((await ended).code).toBe(0)
    expect(source(root)).toBe(SOURCE)
  })

  it.each(["edited", "deleted"] as const)("but not over a file that somebody %s meanwhile: it says so and keeps both", async (how) => {
    const root = repository()
    const edit = `${MUTATED}// somebody's work\n`
    const { ended } = await held(root)
    if (how === "edited") writeFileSync(path.join(root, "src/a.ts"), edit)
    else rmSync(path.join(root, "src/a.ts"))
    writeFileSync(path.join(root, "go.scratch"), "")
    const { code, output } = await ended
    expect(code).toBe(2)
    expect(output).not.toContain("KILLED")
    const [, kept] = /src\/a\.ts was changed by somebody else during the run and is left as it is; its start version is (.*): put that back/.exec(output) ?? []
    expect(readFileSync(kept as string, "utf8")).toBe(SOURCE)
    expect(existsSync(path.join(root, "src/a.ts")) ? source(root) : null).toBe(how === "edited" ? edit : null)
    // The next run does not go over it either.
    const next = await run(root, [HELD])
    expect(next.output).toContain("was changed by somebody else")
    expect(next.code).toBe(2)
    expect(existsSync(kept as string)).toBe(true)
  })

  it("stops when the file of a later mutant was edited meanwhile", async () => {
    const root = repository()
    const { ended } = await held(root, [{ file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }])
    writeFileSync(path.join(root, "src/data.json"), '{ "size": 1, "more": 1 }\n')
    writeFileSync(path.join(root, "go.scratch"), "")
    const { code, output } = await ended
    expect(output).toContain("src/data.json was changed by somebody else during the run")
    expect(output).toMatch(/^KILLED {2}held .*\nhand-mutants: /m)
    expect(code).toBe(2)
    expect(source(root)).toBe(SOURCE)
    expect(readFileSync(path.join(root, "src/data.json"), "utf8")).toBe('{ "size": 1, "more": 1 }\n')
  })

  it("and not over an edit either when the runner is killed: the guard keeps both", async () => {
    const root = repository()
    const edit = `${MUTATED}// somebody's work\n`
    const { pid, tests, ended } = await held(root)
    writeFileSync(path.join(root, "src/a.ts"), edit)
    process.kill(pid, "SIGKILL")
    await ended
    await until("the guard has stopped the tests", () => !isAlive(tests))
    await sleep(500)
    expect(source(root)).toBe(edit)
    const [record] = records(root)
    expect(readFileSync(path.join(root, ".git/hand-mutants", record as string, "original"), "utf8")).toBe(SOURCE)
  })
})
