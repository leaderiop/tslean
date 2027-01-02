import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { environment } from "../scripts/lib/record-key.mjs"
import { stepHash } from "../scripts/lib/step-record.mjs"
import { runEnvironment } from "../scripts/lib/test-record.mjs"
import { endFamily, MARK, wordsOf } from "./support/command-family.mjs"
import { watchOf } from "./support/command-watch.mjs"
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

/** What a process is between two pauses. `S` runs, `exec` and `ending` have neither environment nor command, `closed` is `exec` too and lets nobody read it, `Z` has ended, `other` is another process under the number. */
type State = "S" | "exec" | "closed" | "ending" | "Z" | "gone" | "other"
/** A process with its states before and after it is killed, each for one pause; the last one stays. */
interface Process { readonly before?: readonly State[]; readonly after: readonly State[]; readonly environ?: string; readonly cmdline?: string; readonly parent?: number; readonly uid?: number }

describe.skipIf(!existsSync("/proc/self/environ"))("what is killed has ended, and not only lost its mark (T-P6-877)", () => {
  const MARKED = `PATH=/bin\0${MARK}=before this-mark\0`
  const on = (processes: Readonly<Record<number, Process>>) => {
    const killed = new Map<number, number>()
    const signals: string[] = []
    let pauses = 0
    const stateOf = (pid: number): State => {
      const { before = ["S"], after } = processes[pid]!
      const [states, since] = killed.has(pid) ? [after, killed.get(pid)!] : [before, 0]
      return states[Math.min(pauses - since, states.length - 1)]!
    }
    const ended = endFamily("this-mark", {
      pids: () => Object.keys(processes).map(Number).filter((pid) => stateOf(pid) !== "gone"),
      read: (pid, name) => {
        const [state, { environ = MARKED, cmdline = "node\0", parent = 1, uid = process.getuid!() }] = [stateOf(pid), processes[pid]!]
        if (state === "gone") throw new Error("ENOENT")
        if (name === "stat") return `${pid} (a ) name) ${state === "Z" ? "Z" : "S"} ${parent} 1 1 0 -1 4194304 ${"0 ".repeat(12)}${state === "other" ? 900 : 100} 0`
        if (name === "status") return `Name:\ta\nUid:\t${uid}\t${uid}\n`
        if (state === "closed" && name === "environ") throw new Error("EACCES")
        return state === "S" ? (name === "environ" ? environ : cmdline) : ""
      },
      signal: (pid, name) => {
        signals.push(`${name} ${pid}`)
        if (name === "SIGKILL") killed.set(pid, pauses)
      },
      pause: () => void pauses++,
    })
    return { ...ended, signals, pauses, states: Object.keys(processes).map((pid) => stateOf(Number(pid))) }
  }

  it.each(["gone", "Z", "other"] as const)("waits while a killed process is ending without its mark, until it is: %s", (last) => {
    expect(on({ 7: { after: ["ending", "ending", "ending", last] } })).toEqual({ count: 1, left: [], unknown: [], signals: ["SIGSTOP 7", "SIGKILL 7"], pauses: 3, states: [last] })
  })

  it("names what has not ended at the limit", () => {
    const ended = on({ 7: { after: ["S"] }, 8: { after: ["ending"] }, 9: { after: ["gone"] } })
    expect(ended).toMatchObject({ count: 3, left: [7, 8], unknown: [], pauses: 500 })
    expect(wordsOf(ended, 1)).toBe(", and so were 2 process(es) that it had started; killed and not ended after 5 s: pid 7, 8")
  })

  it("looks again at a process that is in the middle of `exec`, and ends it when it has the mark", () => {
    expect(on({ 7: { before: ["exec", "closed", "S"], after: ["gone"] } })).toMatchObject({ count: 1, left: [], unknown: [], signals: ["SIGSTOP 7", "SIGKILL 7"] })
    expect(on({ 7: { before: ["exec", "S"], after: ["gone"], environ: "PATH=/bin\0" } })).toMatchObject({ count: 0, unknown: [], signals: [], pauses: 1 })
  })

  it("waits for one that is ending by itself, since it can be one of them", () => {
    expect(on({ 7: { before: ["ending", "ending", "gone"], after: [] } })).toMatchObject({ count: 0, unknown: [], signals: [], pauses: 2 })
  })

  it("does not wait for one that began after the look: on a busy machine there is always another", () => {
    const later = (from: number): readonly State[] => [...Array.from({ length: from }, (): State => "gone"), "exec"]
    expect(on({ 7: { before: ["exec", "exec", "gone"], after: [] }, 8: { before: later(1), after: [] }, 9: { before: later(2), after: [] } })).toMatchObject({ unknown: [], pauses: 2 })
  })

  it("names one of which nobody could say whose it is until the limit, and leaves it", () => {
    const ended = on({ 7: { before: ["exec"], after: [] } })
    expect(ended).toMatchObject({ count: 0, unknown: [7], signals: [], pauses: 500 })
    expect(wordsOf(ended)).toBe("; in the middle of a start or an end for 5 s, and nobody can say whose: pid 7")
  })

  it("asks nothing of one that has no environment for good: started without a variable, dead, of another user, or a thread of the kernel", () => {
    const after: readonly State[] = []
    expect(on({ 2: { environ: "", cmdline: "", parent: 0, after }, 5: { environ: "", after }, 6: { before: ["Z"], after }, 7: { before: ["exec"], uid: process.getuid!() + 1, after }, 8: { before: ["exec"], parent: 2, after } })).toMatchObject({ count: 0, unknown: [], signals: [], pauses: 0 })
  })

  it("one that descends from them is ended too, without a mark", () => {
    expect(on({ 7: { after: ["gone"] }, 8: { parent: 7, environ: "", after: ["ending", "gone"] }, 9: { parent: 5, environ: "", after: [] } })).toMatchObject({ count: 2, left: [], signals: ["SIGSTOP 7", "SIGSTOP 8", "SIGKILL 7", "SIGKILL 8"], pauses: 1 })
  })

  it("says nothing of a command that had started nothing", () => {
    expect([wordsOf({ count: 1, left: [], unknown: [] }, 1), wordsOf({ count: 0, left: [], unknown: [] })]).toEqual(["", ""])
  })
})

/** Uses the processor for `part` of each tenth of a second. */
const WORKS = (ms: number, part: number): string =>
  `const end = Date.now() + ${ms}; const turn = () => { const from = process.cpuUsage().user; while (process.cpuUsage().user - from < ${part * 100_000}); if (Date.now() < end) setTimeout(turn, ${100 - part * 100}); else console.log("done") }; turn()`

describe.skipIf(!existsSync("/proc/self/environ"))("a limit by the time of the processor (T-P6-869)", () => {
  it("a command that spins is stopped by what it used, and so is one whose child spins", () => {
    const file = path.join(dir, "pid")
    const spins = "for (;;);"
    expect(failure(() => runCommand(NODE, ["-e", `console.log("so" + " far"); ${spins}`], { processorMs: 1000 })).message).toMatch(/used 1 s of processor time and was killed\n--- the end of its stdout\nso far/)
    expect(failure(() => runCommand(NODE, ["-e", parent(file, `{ stdio: "ignore", detached: true }`, HANGS, spins)], { processorMs: 1500 })).message).toContain("used 1.5 s of processor time and was killed, and so were 1 process(es) that it had started")
    expect(alive(Number(readFileSync(file, "utf8")))).toBe(false)
  })

  it("one that sleeps for ever is stopped by standing still, also when it looks for something now and then", () => {
    const file = path.join(dir, "pid")
    const { message } = failure(() => runCommand(NODE, ["-e", `console.log("so" + " far"); ${parent(file, `{ stdio: "inherit", detached: true }`, HANGS)}`], { processorMs: 60_000, stillMs: 3000 }))
    expect(message).toContain("stood still for 3 s and was killed, and so were 1 process(es) that it had started\n--- the end of its stdout\nso far")
    expect(alive(Number(readFileSync(file, "utf8")))).toBe(false)
  })

  it("one that has ended, and whose child holds the output open, stands still too", () => {
    const file = path.join(dir, "pid")
    expect(failure(() => runCommand(NODE, ["-e", parent(file, `{ stdio: "inherit", detached: true }`, "child.unref(); process.exit(0)")], { processorMs: 60_000, stillMs: 2500 })).message).toContain("stood still for 2.5 s and was killed, and so were 1 process(es)")
    expect(alive(Number(readFileSync(file, "utf8")))).toBe(false)
  })

  it("all that it had written before it was stopped is there", () => {
    const file = path.join(dir, "written")
    const writes = `const fs = require("node:fs"); for (let line = 1; ; line++) { fs.writeSync(1, "line " + line + "\\n"); fs.writeFileSync(${JSON.stringify(file)}, String(line)) }`
    const { message } = failure(() => runCommand(NODE, ["-e", writes], { processorMs: 1000, maxBuffer: 50_000_000 }))
    expect(Number(/line (\d+)\s*$/.exec(message)?.[1])).toBeGreaterThanOrEqual(Number(readFileSync(file, "utf8")))
  })

  it("one that goes on slowly is not stopped, though it takes longer than both limits by the clock", () => {
    const began = performance.now()
    expect(runCommand(NODE, ["-e", WORKS(4000, 0.1)], { processorMs: 2500, stillMs: 2500 })).toEqual({ code: 0, stdout: "done\n", stderr: "" })
    expect(performance.now() - began).toBeGreaterThan(4000)
  })

  it("the command gets and gives the same as with a limit by the clock", () => {
    const script = `process.stdin.on("data", (text) => { console.log("read " + text, process.cwd(), process.env.GIVEN); console.error("said"); process.exitCode = 3 })`
    const options = { input: "this", cwd: "/", env: { GIVEN: "yes" } }
    expect(runCommand(NODE, ["-e", script], { ...options, processorMs: 60_000 })).toEqual(runCommand(NODE, ["-e", script], options))
    expect(runCommand(NODE, ["-e", `process.stdout.write("x".repeat(5_000_000))`], { processorMs: 60_000 }).stdout).toHaveLength(5_000_000)
    const ends = ["process.kill(process.pid, 'SIGKILL')", "console.log('x'.repeat(5000))"].map((text) => failure(() => runCommand(NODE, ["-e", text], { processorMs: 60_000, maxBuffer: 1000 })).message)
    expect(ends).toEqual([expect.stringContaining("was ended by SIGKILL"), expect.stringContaining("wrote more than 1000 bytes")])
    expect(failure(() => runCommand("/no/such/program", [], { processorMs: 60_000 })).message).toContain("was not started: ")
  })

  it("is a number above 0, and not beside a limit by the clock", () => {
    for (const limits of [{ processorMs: 0 }, { processorMs: Infinity }, { processorMs: 1000, stillMs: 0 }, { processorMs: 1000, limitMs: 1000 }]) expect(() => runCommand(NODE, ["-e", ""], limits), JSON.stringify(limits)).toThrow(RangeError)
  })
})

describe("the rule of that limit", () => {
  /** What it says at each second of `seconds`, with the account `at` gives for it. */
  const said = (seconds: number, at: (second: number) => { used: number; queued: number } | null) => {
    const look = watchOf({ processorMs: 10_000, stillMs: 100_000 }, 0)
    for (let second = 1; second <= seconds; second++) {
      const why = look(second * 1000, at(second))
      if (why !== null) return `${second} s: ${why}`
    }
    return "goes on"
  }

  it("a command that waits for a busy processor goes on, whatever the clock says", () => {
    expect(said(3000, (second) => ({ used: second * 3, queued: second * 900 }))).toBe("goes on")
  })

  it("one that wants the processor for less than a hundredth of the time stands still, and one that wants it for more does not", () => {
    expect(said(3000, (second) => ({ used: 400 + second * 5, queued: 0 }))).toBe("100 s: stood still for 100 s and was killed")
    expect(said(900, (second) => ({ used: second * 11, queued: 0 }))).toBe("goes on")
  })

  it("standing still begins anew with each work", () => {
    expect(said(3000, (second) => ({ used: second < 90 ? 0 : 2000, queued: 0 }))).toBe("190 s: stood still for 100 s and was killed")
  })

  it("is there at the whole of it, not before", () => {
    expect(said(60, (second) => ({ used: second < 20 ? 0 : 9_999, queued: 0 }))).toBe("goes on")
    expect(said(60, (second) => ({ used: second < 20 ? 0 : 10_000, queued: 0 }))).toBe("20 s: used 10 s of processor time and was killed")
  })

  it("the end of a child takes what it had out of the account, and the work after it still counts", () => {
    expect(said(900, (second) => ({ used: second < 2 ? 9_000 : second * 11, queued: 0 }))).toBe("goes on")
    expect(said(900, (second) => ({ used: 0, queued: second < 2 ? 90_000 : second * 11 }))).toBe("goes on")
  })

  it("where the system says nothing, the clock is the limit", () => {
    expect(said(3000, () => null)).toBe("100 s: stood still for 100 s and was killed")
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
