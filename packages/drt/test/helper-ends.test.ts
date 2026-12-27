import { execFileSync, spawn as nodeSpawn } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

/* T-P6-391: a helper ends with the process that started it. Each test starts a parent (a Node process of its own) that
 * starts a helper which computes for ever and never reads its input again, ends the parent in one way, and looks for the
 * helper's processes. Here: the list of the watchdog, and the oracle of the differential run. The Lean toolchain is in
 * packages/cli/test/helper-ends.test.ts, the oracle of the translator's tests in packages/translate/test/oracle-process.test.ts. */

interface Parent {
  readonly pid: number
  readonly stderr: { on(event: "data", listener: (chunk: unknown) => void): void }
  on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  kill(signal: "SIGKILL"): boolean
}
const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly detached?: boolean; readonly env?: Readonly<Record<string, string | undefined>>; readonly stdio: readonly ["ignore", "ignore", "pipe"] }) => Parent
const run = execFileSync as unknown as (command: string, args: readonly string[], options: { readonly encoding: "utf8"; readonly stdio: readonly ["ignore", "pipe", "ignore"] }) => string
const chmod = chmodSync as unknown as (path: string, mode: number) => void
const host = (globalThis as unknown as { readonly process: { readonly execPath: string; readonly platform: string; readonly env: Readonly<Record<string, string | undefined>>; kill(pid: number, signal: string): void } }).process

const SRC = join(import.meta.dirname, "../src")
const dir = mkdtempSync(join(tmpdir(), "tsl-drt-helper-ends-"))
const pidFiles: string[] = []
let count = 0
const fresh = (name: string): string => join(dir, `${count++}-${name}`)

/** What a helper wrote down; nothing before its first line. */
const textOf = (file: string): string => {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return ""
  }
}
const pidsOf = (file: string): number[] => textOf(file).split("\n").filter((l) => l !== "").map(Number)
/** Running: neither gone nor a zombie nobody has waited for yet. */
const running = (pid: number): boolean => {
  try {
    return !run("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).startsWith("Z")
  } catch {
    return false
  }
}
/** The acceptance bound: gone within 5 s. */
const gone = (pids: readonly number[]): Promise<void> => vi.waitFor(() => expect(pids.filter(running)).toEqual([]), { timeout: 5000, interval: 50 })

/** A helper that is busy for ever once it got a line, and so is a child of its own (an oracle behind a proxy). */
function busyHelper(): { readonly path: string; readonly pids: string } {
  const path = fresh("helper")
  const pids = fresh("pids")
  pidFiles.push(pids)
  writeFileSync(path, `#!/bin/sh\nread -r line\nsh -c 'echo $$ >> ${pids}; while :; do :; done' &\necho $$ >> ${pids}\nwhile :; do :; done\n`)
  chmod(path, 0o755)
  return { path, pids }
}

/** A Node process that runs `body`; `$SRC` is this package's source. */
function parent(body: string, options: { readonly detached?: boolean; readonly env?: Readonly<Record<string, string | undefined>> } = {}): { readonly child: Parent; readonly ended: Promise<{ readonly code: number | null; readonly signal: string | null }>; readonly errors: () => string } {
  const file = fresh("parent.mjs")
  writeFileSync(file, body.replaceAll("$SRC", SRC))
  const child = spawn(host.execPath, ["--experimental-strip-types", "--no-warnings", file], { ...options, stdio: ["ignore", "ignore", "pipe"] })
  let errors = ""
  child.stderr.on("data", (chunk) => { errors += String(chunk) })
  return { child, ended: new Promise((done) => child.on("exit", (code, signal) => done({ code, signal }))), errors: () => errors }
}

afterEach(() => {
  for (const pid of pidFiles.splice(0).flatMap(pidsOf)) {
    try {
      host.kill(pid, "SIGKILL")
    } catch {
      // gone, as the test asserts
    }
  }
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const ENDS = {
  "SIGKILL": { how: "setInterval(() => {}, 1000)", end: { code: null, signal: "SIGKILL" } },
  "a normal end": { how: "process.exit(0)", end: { code: 0, signal: null } },
  "a thrown error": { how: `throw new Error("the parent fails")`, end: { code: 1, signal: null } },
} as const

describe("the oracle of the differential run ends with its parent", { timeout: 60_000 }, () => {
  const program = (helper: string, pids: string, timeoutMs: number, then: string): string => `
import { existsSync, readFileSync } from "node:fs"
import { OracleProcess } from "$SRC/run.ts"
const oracle = new OracleProcess({ command: ${JSON.stringify(helper)}, args: [], cwd: ${JSON.stringify(dir)} }, ${timeoutMs})
void oracle.ask(["{}"]).then((answers) => { if (${timeoutMs} < 60000) console.error(JSON.stringify(answers)) })
const both = setInterval(() => {
  if (!existsSync(${JSON.stringify(pids)}) || readFileSync(${JSON.stringify(pids)}, "utf8").split("\\n").length < 3) return
  clearInterval(both)
  ${then}
}, 20)
`
  for (const [name, { how, end }] of Object.entries(ENDS)) {
    it(`${name}: the oracle and its child, both in an endless loop, are gone`, async () => {
      const { path, pids } = busyHelper()
      const { child, ended } = parent(program(path, pids, 600_000, how))
      try {
        await vi.waitFor(() => expect(pidsOf(pids)).toHaveLength(2), { timeout: 30_000, interval: 20 })
        if (name === "SIGKILL") {
          expect(pidsOf(pids).filter(running)).toHaveLength(2)
          child.kill("SIGKILL")
        }
        expect(await ended).toEqual(end)
        await gone(pidsOf(pids))
      } finally {
        child.kill("SIGKILL")
      }
    })
  }
  it("SIGKILL of the whole process group of the parent: the watchdog is not in it", async () => {
    const { path, pids } = busyHelper()
    const { child, ended } = parent(program(path, pids, 600_000, ENDS.SIGKILL.how), { detached: true })
    try {
      await vi.waitFor(() => expect(pidsOf(pids)).toHaveLength(2), { timeout: 30_000, interval: 20 })
      host.kill(-child.pid, "SIGKILL")
      expect(await ended).toEqual(ENDS.SIGKILL.end)
      await gone(pidsOf(pids))
    } finally {
      child.kill("SIGKILL")
    }
  })
  it("a time-out: both are gone while the parent goes on", async () => {
    const { path, pids } = busyHelper()
    const { child, errors } = parent(program(path, pids, 1500, "setInterval(() => {}, 1000)"))
    try {
      await vi.waitFor(() => expect(errors()).toBe(`[{"k":"timeout","ms":1500}]\n`), { timeout: 30_000, interval: 20 })
      expect(pidsOf(pids)).toHaveLength(2)
      await gone(pidsOf(pids))
      expect(running(child.pid)).toBe(true)
    } finally {
      child.kill("SIGKILL")
    }
  })
})

describe("the watchdog (helper-watch.ts)", { timeout: 60_000 }, () => {
  /** Starts `n` plain sleeping children, not one of them the leader of a group, and writes their pids down. */
  const sleepers = (pids: string, n: number): string => `
import { appendFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { helperEnded, helperStarted } from "$SRC/helper-watch.ts"
const all = Array.from({ length: ${n} }, () => spawn("sleep", ["1000"], { stdio: "ignore" }))
for (const s of all) { appendFileSync(${JSON.stringify(pids)}, s.pid + "\\n"); s.unref() }
`
  const pidFile = (): string => {
    const pids = fresh("pids")
    pidFiles.push(pids)
    return pids
  }
  it("a helper that ended is off the list, at every place of it; the others are killed; the watchdog does not keep the parent alive", async () => {
    const pids = pidFile()
    const { ended } = parent(`${sleepers(pids, 5)}
for (const s of all) helperStarted(s.pid)
for (const i of [0, 2, 4]) helperEnded(all[i].pid)`)
    expect(await ended).toEqual({ code: 0, signal: null })
    const [a, b, c, d, e] = pidsOf(pids) as [number, number, number, number, number]
    await gone([b, d])
    expect([a, c, e].filter(running)).toEqual([a, c, e])
  })
  /** A parent whose one helper is the shell program `text`, in the parent's own group (so only the list of descendants
   * reaches its children); the parent ends once `n` pids are written down. */
  const shell = (pids: string, text: string, n: number): string => `
import { existsSync, readFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { helperStarted } from "$SRC/helper-watch.ts"
helperStarted(spawn("/bin/sh", ["-c", ${JSON.stringify(text)}], { stdio: "ignore" }).pid)
setInterval(() => { if (existsSync(${JSON.stringify(pids)}) && readFileSync(${JSON.stringify(pids)}, "utf8").split("\\n").length > ${n}) process.exit(0) }, 20)
`
  it("a descendant of any depth is killed", async () => {
    const pids = pidFile()
    const { ended } = parent(shell(pids, `/bin/sh -c '/bin/sh -c "sleep 1000 & echo \\$! >> ${pids}; wait" & echo $! >> ${pids}; wait' & echo $! >> ${pids}; wait`, 3))
    expect(await ended).toEqual({ code: 0, signal: null })
    expect(pidsOf(pids)).toHaveLength(3)
    await gone(pidsOf(pids))
  })
  /** The descendants are found in two ways. Linux names the children of a process, and nobody looks at the processes of the machine:
   * `ps` is not asked, whose list would be an input of every test that starts a helper (T-P6-404). Elsewhere `ps` lists all; here it
   * lists those of this test, with a process that is not the helper's, which stays. */
  it.runIf(host.platform === "linux").each([["/proc", 0], ["ps", 4]])("a descendant of any depth is killed, found by %s", async (way, times) => {
    const [pids, stranger, asked, bin] = [pidFile(), pidFile(), fresh("asked"), fresh("bin")]
    mkdirSync(bin)
    writeFileSync(join(bin, "ps"), `#!/bin/sh
echo "$*" >> ${asked}
exec /usr/bin/ps -o pid= -o ppid= -p "$(cat ${pids} ${stranger} | tr '\n' ',')1"
`)
    chmod(join(bin, "ps"), 0o755)
    const watch = fresh("helper-watch.ts")
    const source = readFileSync(join(SRC, "helper-watch.ts"), "utf8")
    expect(source).toContain('"/proc/')
    writeFileSync(watch, way === "ps" ? source.replaceAll('"/proc/', '"/no-such-folder/') : source)
    const tree = `/bin/sh -c '/bin/sh -c "sleep 1000 & echo \\$! >> ${pids}; wait" & echo $! >> ${pids}; wait' & echo $! >> ${pids}; wait`
    const { child, ended, errors } = parent(`import { appendFileSync } from "node:fs"
import { spawn as other } from "node:child_process"
const sleeper = other("sleep", ["1000"], { stdio: "ignore", detached: true })
sleeper.unref()
appendFileSync(${JSON.stringify(stranger)}, sleeper.pid + "\\n")
${shell(pids, tree, 3).replace("$SRC/helper-watch.ts", watch)}`, { env: { ...host.env, PATH: `${bin}:${host.env["PATH"] ?? ""}` } })
    try {
      const end = await ended
      expect(end, errors()).toEqual({ code: 0, signal: null })
      expect(pidsOf(pids)).toHaveLength(3)
      await gone(pidsOf(pids))
      expect(pidsOf(stranger).filter(running)).toHaveLength(1)
      // Once for the helper and once for each of the three below it.
      expect(textOf(asked)).toBe("-A -o pid= -o ppid=\n".repeat(times))
    } finally {
      child.kill("SIGKILL")
    }
  })
  it("a child that another thread of the helper started is killed: every thread has its own list of children", async () => {
    const pids = pidFile()
    const thread = `const c = require("node:child_process").spawn("sleep", ["1000"]); require("node:fs").appendFileSync(${JSON.stringify(pids)}, c.pid + "\\n")`
    const code = `new (require("node:worker_threads").Worker)(${JSON.stringify(thread)}, { eval: true })`
    const { ended } = parent(`import { existsSync, readFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { helperStarted } from "$SRC/helper-watch.ts"
helperStarted(spawn(process.execPath, ["-e", ${JSON.stringify(code)}], { stdio: "ignore" }).pid)
setInterval(() => { if (existsSync(${JSON.stringify(pids)}) && readFileSync(${JSON.stringify(pids)}, "utf8").endsWith("\\n")) process.exit(0) }, 20)
`)
    expect(await ended).toEqual({ code: 0, signal: null })
    expect(pidsOf(pids)).toHaveLength(1)
    await gone(pidsOf(pids))
  })
  it("a helper that keeps starting children leaves none: it is stopped before they are listed", async () => {
    const pids = pidFile()
    const { ended } = parent(shell(pids, `while :; do sleep 1000 & echo $! >> ${pids}; sleep 0.01; done`, 10))
    expect(await ended).toEqual({ code: 0, signal: null })
    await vi.waitFor(() => expect(pidsOf(pids).filter(running)).toEqual([]), { timeout: 5000, interval: 50 })
  })
  it("a helper that could not be started has no pid: nothing is signalled, least of all the group of the caller", async () => {
    // `kill(-0)` is the caller's own group, so the parent leads one of its own.
    const { ended } = parent(`import { helperEnded, helperStarted } from "$SRC/helper-watch.ts"
helperStarted(undefined)
helperEnded(undefined)
helperEnded(0)`, { detached: true })
    expect(await ended).toEqual({ code: 0, signal: null })
  })
  it("one watchdog for all helpers of a process, gone after it; one that was killed is replaced at the next start", async () => {
    const pids = pidFile()
    const dogs = fresh("dogs")
    const { ended, errors } = parent(`${sleepers(pids, 3)}
import { childrenOf } from "$SRC/../test/support/children.ts"
const dogs = () => childrenOf(process.pid).filter(({ args }) => args.endsWith(" tsl-helper-watch")).map(({ pid }) => pid)
helperStarted(all[0].pid)
helperStarted(all[1].pid)
const first = dogs()
process.kill(first[0], "SIGKILL")
await new Promise((done) => setTimeout(done, 300))
helperStarted(all[2].pid)
appendFileSync(${JSON.stringify(dogs)}, [first.length, ...first, ...dogs()].join("\\n") + "\\n")`)
    expect(await ended, errors()).toEqual({ code: 0, signal: null })
    const [length, first, second, ...more] = pidsOf(dogs)
    expect(length).toBe(1)
    expect(second).not.toBe(first)
    expect(more).toEqual([])
    await gone([second!, pidsOf(pids)[2]!])
  })
})
