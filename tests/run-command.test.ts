import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { environment } from "../scripts/lib/record-key.mjs"
import { stepHash } from "../scripts/lib/step-record.mjs"
import { runEnvironment } from "../scripts/lib/test-record.mjs"
import { CommandFailure, outputOf, runCommand } from "./support/run-command.mjs"

const NODE = process.execPath
const HANGS = "setInterval(() => {}, 1000)"

let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "tsl-run-command-"))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const failure = (run: () => unknown): CommandFailure => {
  try {
    run()
  } catch (error) {
    if (error instanceof CommandFailure) return error
    throw error
  }
  throw new Error("the command came back")
}

const alive = (pid: number): boolean => {
  try {
    return !/^\d+ \(.*\) [ZX] /s.test(readFileSync(`/proc/${pid}/stat`, "utf8"))
  } catch {
    return false
  }
}

describe("a command that ends by itself", () => {
  it("answers its exit code and what it wrote, and reads its input", () => {
    const script = `process.stdin.on("data", (text) => { console.log("read " + text); console.error("said"); process.exitCode = 3 })`
    expect(runCommand(NODE, ["-e", script], { input: "this" })).toEqual({ code: 3, stdout: "read this\n", stderr: "said\n" })
  })

  it("runs in the folder and the environment that it is given", () => {
    expect(runCommand(NODE, ["-e", "console.log(process.cwd(), process.env.GIVEN)"], { cwd: "/", env: { GIVEN: "yes" } }).stdout).toBe("/ yes\n")
  })
})

describe("a command that has to succeed", () => {
  it("answers its stdout alone", () => {
    expect(outputOf(NODE, ["-e", `console.log(process.env.GIVEN); console.error("said")`], { env: { GIVEN: "yes" } })).toBe("yes\n")
  })

  it("throws for any other exit code, with the command, the code and what it had written", () => {
    const { message } = failure(() => outputOf(NODE, ["-e", `console.error("no" + " such thing"); process.exitCode = 3`]))
    expect(message).toMatch(/^\S+ -e console\.error\("no" \+ " such thing"\)/)
    expect(message).toContain("ended with exit code 3")
    expect(message).toContain("--- the end of its stderr\nno such thing")
  })

  it("throws after its limit too", () => {
    expect(failure(() => outputOf(NODE, ["-e", HANGS], { limitMs: 1500 })).message).toContain("did not end within 1.5 s and was killed")
  })
})

describe("a command that does not", () => {
  it("throws after its limit, with the command, the limit and what it had written", () => {
    const { message } = failure(() => runCommand(NODE, ["-e", `console.log("so" + " far"); ${HANGS}`], { limitMs: 1500 }))
    expect(message).toMatch(/^\S+ -e console\.log\("so" \+ " far"\)/)
    expect(message).toContain("did not end within 1.5 s and was killed")
    expect(message).toContain("so far")
  })

  it("has no exit code, however it was ended", () => {
    const error = failure(() => runCommand(NODE, ["-e", "process.kill(process.pid, 'SIGKILL')"]))
    expect(error.message).toContain("was ended by SIGKILL")
    expect(error).not.toHaveProperty("status")
    expect(error).not.toHaveProperty("code")
  })

  it("throws when it was not started, and when it wrote more than fits", () => {
    expect(failure(() => runCommand("/no/such/program")).message).toContain("was not started: ")
    expect(failure(() => runCommand(NODE, ["-e", "console.log('x'.repeat(5000))"], { maxBuffer: 1000 })).message).toContain("wrote more than 1000 bytes")
  })

  it.each([0, -1, Infinity, Number.NaN])("takes no limit of %s: a command always has one", (limitMs) => {
    expect(() => runCommand(NODE, ["-e", ""], { limitMs })).toThrow(RangeError)
  })
})

/** Starts a sleeping program, writes its number to `file`, and goes on as `after` says. */
const parent = (file: string, options: string, after: string, child = HANGS): string =>
  `const child = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(child)}], ${options}); require("node:fs").writeFileSync(${JSON.stringify(file)}, String(child.pid)); ${after}`

// Linux only: elsewhere nothing says what an ended process had started.
describe.skipIf(!existsSync("/proc/self/environ"))("what the command had started ends with it", () => {
  it.each([
    ["a child", `{ stdio: "ignore" }`],
    ["a child that holds the output open", `{ stdio: "inherit" }`],
    ["a child that leads a session of its own", `{ stdio: "ignore", detached: true }`],
  ])("%s", (_, options) => {
    const file = path.join(dir, "pid")
    expect(failure(() => runCommand(NODE, ["-e", parent(file, options, HANGS)], { limitMs: 2500 })).message).toContain("and so were 1 process(es) that it had started")
    expect(alive(Number(readFileSync(file, "utf8")))).toBe(false)
  })

  it("the child of a child, also one whose environment was emptied", () => {
    const [first, second] = [path.join(dir, "first"), path.join(dir, "second")]
    const between = parent(second, `{ stdio: "ignore", detached: true, env: {} }`, HANGS)
    failure(() => runCommand(NODE, ["-e", parent(first, `{ stdio: "ignore", detached: true }`, HANGS, between)], { limitMs: 3500 }))
    expect([first, second].map((file) => alive(Number(readFileSync(file, "utf8"))))).toEqual([false, false])
  })

  it("a child whose parent has ended by itself and that holds the output open", () => {
    const file = path.join(dir, "pid")
    failure(() => runCommand(NODE, ["-e", parent(file, `{ stdio: "inherit", detached: true }`, "child.unref(); process.exit(0)")], { limitMs: 2500 }))
    expect(alive(Number(readFileSync(file, "utf8")))).toBe(false)
  })

  it("a command inside the command, and nothing of another command", () => {
    const [mine, other] = [path.join(dir, "mine"), path.join(dir, "other")]
    // This one ends by itself and leaves its child: it is not what the next command started.
    runCommand(NODE, ["-e", parent(other, `{ stdio: "ignore", detached: true }`, "child.unref(); process.exit(0)")])
    const left = Number(readFileSync(other, "utf8"))
    try {
      const inner = `import(${JSON.stringify(new URL("./support/run-command.mjs", import.meta.url).href)}).then(({ runCommand }) => runCommand(process.execPath, ["-e", ${JSON.stringify(parent(mine, `{ stdio: "ignore" }`, HANGS))}]))`
      failure(() => runCommand(NODE, ["-e", inner], { limitMs: 3500 }))
      expect(alive(Number(readFileSync(mine, "utf8")))).toBe(false)
      expect(alive(left)).toBe(true)
    } finally {
      process.kill(left, "SIGKILL")
    }
  })
})

describe("what two commands get differs in one variable, and no key of a recorded result holds it (T-P6-506)", () => {
  const given = (env: Record<string, string | undefined> = process.env): Record<string, string> =>
    JSON.parse(outputOf(NODE, ["-e", "console.log(JSON.stringify(process.env))"], { env })) as Record<string, string>
  const names = (env: Record<string, string>, other: Record<string, string>) => Object.keys({ ...env, ...other }).filter((name) => env[name] !== other[name])

  it("the key of a check step is the same, and another variable changes it", () => {
    const hash = (env: Record<string, string>) => stepHash({ file: "x.mjs", path: import.meta.filename, inputs: { files: [import.meta.filename] } }, { root: dir, env })
    const [one, two] = [given(), given()]
    expect(names(one, two)).toEqual(["TSL_TEST_COMMAND"])
    expect(hash(two)).toBe(hash(one))
    expect(hash({ ...one, TSL_TEST_COMMANDS: "x" })).not.toBe(hash(one))
  })

  it("the environment in the key of a test file and of a suite is the same, and the run still gets the variable", () => {
    const [one, two] = [given(), given()]
    expect(environment(dir, two)).toEqual(environment(dir, one))
    expect(environment(dir, runEnvironment(two))).toEqual(environment(dir, runEnvironment(one)))
    expect(environment(dir, { ...one, TSL_TEST_COMMANDS: "x" })).not.toEqual(environment(dir, one))
    expect(runEnvironment(one)).toMatchObject({ TSL_TEST_COMMAND: one.TSL_TEST_COMMAND })
  })
})
