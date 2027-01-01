import { execFileSync, spawn as nodeSpawn, spawnSync } from "node:child_process"
import { chmodSync, closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { HOLDS, LeanToolchainError, processToolchain } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { boundedToolchain } from "../src/lean/start.ts"
import { withLean } from "./support/fake-lake.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/* T-P6-391: `lake`, the `lean` processes it starts and the shards of `drt --jobs` end with the command that started
 * them, also when that is killed and also while they compute. The parent of each test is a Node process of its own; the
 * fake `lake` and its child `lean` compute for ever. The watchdog itself is tested in packages/drt/test/helper-ends.test.ts. */

interface Parent {
  readonly pid: number
  readonly stderr: { on(event: "data", listener: (chunk: unknown) => void): void }
  on(event: "close", listener: (code: number | null, signal: string | null) => void): void
  kill(signal: "SIGKILL"): boolean
}
const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly env?: Readonly<Record<string, string>>; readonly stdio: readonly ["ignore", "ignore", "pipe"] }) => Parent
const sleeperIn = nodeSpawn as unknown as (command: "sleep", args: readonly string[], options: { readonly stdio: readonly [number, "ignore", "ignore"] }) => Pick<Parent, "pid" | "kill">
const chmod = chmodSync as unknown as (path: string, mode: number) => void
const host = (globalThis as unknown as { readonly process: { readonly execPath: string; readonly pid: number; kill(pid: number, signal: string): void } }).process

const REPO = resolve(import.meta.dirname, "../../..")
/** The two doors of the Lean module; each has its own way to end lake with its caller (T-P6-415). */
const DOORS = [
  { door: "index.ts", adapter: "processToolchain", unlimited: "{}", over: processToolchain },
  { door: "start.ts", adapter: "boundedToolchain", unlimited: "{ timeoutMs: 600000 }", over: (lake: Parameters<typeof processToolchain>[0]) => boundedToolchain(lake, { timeoutMs: 600_000 }) },
] as const
type Door = (typeof DOORS)[number]
const dir = mkdtempSync(join(tmpdir(), "tsl-cli-helper-ends-"))
const pidFiles: string[] = []
let count = 0
const fresh = (name: string): string => join(dir, `${count++}-${name}`)
const pidFile = (): string => {
  const file = fresh("pids")
  pidFiles.push(file)
  return file
}
/** What a helper wrote down; nothing before its first line. */
const textOf = (file: string): string => {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return ""
  }
}
const pidsOf = (file: string): number[] => textOf(file).split(/\s+/).filter((l) => l !== "").map(Number)
/** `ps` ends with 1 when there is no such process. One that is killed at its limit throws: it is no answer. */
const running = (pid: number): boolean => {
  const { code, stdout } = runCommand("ps", ["-o", "stat=", "-p", String(pid)], { limitMs: 60_000 })
  return code === 0 && !stdout.startsWith("Z")
}
const gone = (pids: readonly number[]): Promise<void> => vi.waitFor(() => expect(pids.filter(running)).toEqual([]), { timeout: 5000, interval: 50 })
const script = (name: string, text: string): string => {
  const path = fresh(name)
  writeFileSync(path, text)
  chmod(path, 0o755)
  return path
}
const fakeLake = (text: string): string => script("lake.sh", text)
const busyLake = (pids: string): string => fakeLake(`#!/bin/sh\n/bin/sh -c 'echo $$ >> ${pids}; while :; do :; done' &\necho $$ >> ${pids}\nwhile :; do :; done\n`)

function parent(args: readonly string[], options: { readonly env?: Readonly<Record<string, string>> } = {}): { readonly child: Parent; readonly ended: Promise<{ readonly code: number | null; readonly signal: string | null }>; readonly errors: () => string } {
  const child = spawn(host.execPath, ["--experimental-strip-types", "--no-warnings", ...args], { ...options, stdio: ["ignore", "ignore", "pipe"] })
  let errors = ""
  child.stderr.on("data", (chunk) => { errors += String(chunk) })
  return { child, ended: new Promise((done) => child.on("close", (code, signal) => done({ code, signal }))), errors: () => errors }
}
function programOf({ door, adapter }: Door, lake: string, options: string, body: string): string {
  const file = fresh("parent.mjs")
  writeFileSync(file, `import { existsSync, readFileSync } from "node:fs"
import { ${adapter} as toolchain } from ${JSON.stringify(join(import.meta.dirname, "../src/lean", door))}
const cwd = ${JSON.stringify(dir)}
const lean = toolchain({ path: ${JSON.stringify(lake)}, source: "TSL_LAKE" }, ${options})
const lines = (file) => existsSync(file) ? readFileSync(file, "utf8").split("\\n").length - 1 : 0
const busy = async (file) => { while (lines(file) < 2) await new Promise((done) => setTimeout(done, 20)) }
${body}`)
  return file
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

describe.each(DOORS)("lake and its lean, both in an endless loop, end with the parent ($door)", { timeout: 60_000 }, (door) => {
  const program = (lake: string, options: string, body: string): string => programOf(door, lake, options === "{}" ? door.unlimited : options, body)
  const killed = { code: null, signal: "SIGKILL" }
  for (const [name, options, call, end] of [
    ["SIGKILL during a blocking build", "{}", () => `lean.build(cwd, ["X"])`, killed],
    ["SIGKILL during a blocking build with a time limit", "{ timeoutMs: 600000 }", () => `lean.build(cwd, ["X"])`, killed],
    ["SIGKILL during an elaboration", "{}", () => `lean.elaborate(cwd, { name: "p", file: "P.lean", text: "" })`, killed],
    ["SIGKILL during a build that does not block", "{}", () => `await lean.buildAsync(cwd, ["X"])`, killed],
    ["a normal end during a build that does not block", "{}", (pids: string) => `void lean.buildAsync(cwd, ["X"])\nawait busy(${JSON.stringify(pids)})\nprocess.exit(0)`, { code: 0, signal: null }],
    ["a thrown error during a build that does not block", "{}", (pids: string) => `void lean.buildAsync(cwd, ["X"])\nawait busy(${JSON.stringify(pids)})\nthrow new Error("the command fails")`, { code: 1, signal: null }],
  ] as const) {
    it(name, async () => {
      const pids = pidFile()
      const { child, ended, errors } = parent([program(busyLake(pids), options, call(pids))])
      try {
        await vi.waitFor(() => expect(pidsOf(pids), errors()).toHaveLength(2), { timeout: 30_000, interval: 20 })
        if (end === killed) {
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
  for (const [name, call] of [["blocking", `try { lean.build(cwd, ["X"]) } catch (e) { console.error(e.name) }`], ["not blocking", `await lean.buildAsync(cwd, ["X"]).catch((e) => console.error(e.name))`]] as const) {
    it(`a time-out (${name}): both are gone while the parent goes on`, async () => {
      const pids = pidFile()
      const { child, errors } = parent([program(busyLake(pids), "{ timeoutMs: 1500 }", `${call}\nsetInterval(() => {}, 1000)`)])
      try {
        await vi.waitFor(() => expect(errors()).toBe("LeanToolchainTimeout\n"), { timeout: 30_000, interval: 20 })
        expect(pidsOf(pids)).toHaveLength(2)
        await gone(pidsOf(pids))
        expect(running(child.pid)).toBe(true)
      } finally {
        child.kill("SIGKILL")
      }
    })
  }
  if (door.door === "index.ts") it("SIGKILL when lake itself is gone and its lean still holds the output: the group is killed", async () => {
    const pids = pidFile()
    const lake = fakeLake(`#!/bin/sh\n/bin/sh -c 'echo $$ >> ${pids}; while :; do :; done' &\nexit 0\n`)
    const { child, ended } = parent([program(lake, "{}", `await lean.buildAsync(cwd, [])`)])
    try {
      await vi.waitFor(() => expect(pidsOf(pids)).toHaveLength(1), { timeout: 30_000, interval: 20 })
      child.kill("SIGKILL")
      expect(await ended).toEqual(killed)
      await gone(pidsOf(pids))
    } finally {
      child.kill("SIGKILL")
    }
  })
  it("SIGKILL of a parent whose PATH names no system directory", async () => {
    const pids = pidFile()
    const { child, ended } = parent([program(busyLake(pids), "{}", `lean.build(cwd, [])`)], { env: { PATH: "/nonexistent" } })
    try {
      await vi.waitFor(() => expect(pidsOf(pids)).toHaveLength(2), { timeout: 30_000, interval: 20 })
      child.kill("SIGKILL")
      expect(await ended).toEqual(killed)
      await gone(pidsOf(pids))
    } finally {
      child.kill("SIGKILL")
    }
  })
  if (door.door === "index.ts") it("a build works after the watchdog was killed, before the parent has seen that", async () => {
    const lake = fakeLake(`#!/bin/sh\necho built\n`)
    const { ended, errors } = parent([program(lake, "{}", `const { execFileSync } = await import("node:child_process")
lean.build(cwd, [])
const { childrenOf } = await import(${JSON.stringify(join(REPO, "packages/drt/test/support/children.ts"))})
const dog = childrenOf(process.pid).find(({ args }) => args.endsWith(" tsl-helper-watch"))
process.kill(dog.pid, "SIGKILL")
execFileSync("sleep", ["0.3"])
console.error(JSON.stringify(lean.build(cwd, [])))`)])
    expect(await ended, errors()).toEqual({ code: 0, signal: null })
    expect(JSON.parse(errors())).toEqual({ exit: 0, diagnostics: [], lines: ["built"] })
  })
})

/** Lines of a fake lake: what its descriptors 3 to 9 are. */
const DESCRIPTORS = 'for n in 3 4 5 6 7 8 9; do readlink "/proc/$$/fd/$n"; done\n'
const HAS_FLOCK = spawnSync("flock", ["--version"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).status === 0
/** A build holds a lock on the folder of its workspace (T-P6-422), where there is a `flock`. */
const lockOf = (workspace: string): readonly string[] => (HAS_FLOCK ? [realpathSync(workspace)] : [])

// T-P6-499: a test that only waits for the lock of another build reaches its time limit, and nothing said why.
describe.runIf(HAS_FLOCK)("a build that waits for another one", { timeout: 240_000 }, () => {
  it("says so after 10 s, with the process that holds the lock, through each door, blocking or not; one that waits less says nothing", async () => {
    // The one that holds the lock ends when this test says so, and each that waits has asked `--no-build` before.
    const [go, askers] = [fresh("go"), fresh("askers")]
    const lake = fakeLake(`#!/bin/sh\nif [ "$2" = --no-build ]; then echo "$3" >> ${askers}; exit 3; fi\n[ "$2" = long ] && until [ -e ${go} ]; do sleep 0.1; done\nfor n in 3 4 5 6 7 8 9; do readlink "/proc/$$/fd/$n"; done\nexit 0\n`)
    const holder = processToolchain({ path: lake, source: "TSL_LAKE" }).buildAsync!(dir, ["long"])
    const holding = (): boolean => spawnSync("flock", ["--nonblock", dir, "true"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" }).status === 1
    await vi.waitFor(() => expect(holding()).toBe(true), { timeout: 60_000, interval: 50 })
    const waiting = DOORS.flatMap((door) => ["lean.build", "await lean.buildAsync"].map((call) => parent([programOf(door, lake, door.unlimited, `console.error(JSON.stringify(${call}(cwd, ["x", "y"])))`)])))
    await vi.waitFor(() => expect(waiting.map(({ errors }) => errors().endsWith("\n"))).toEqual([true, true, true, true]), { timeout: 60_000, interval: 50 })
    const late = parent([programOf(DOORS[0], lake, DOORS[0].unlimited, `console.error(JSON.stringify(lean.build(cwd, ["z"])))`)])
    await vi.waitFor(() => expect(textOf(askers)).toContain("z\n"), { timeout: 60_000, interval: 50 })
    writeFileSync(go, "")
    expect((await holder).exit).toBe(0)
    const answer = `${JSON.stringify({ exit: 0, diagnostics: [], lines: lockOf(dir) })}\n`
    for (const { ended, errors } of waiting) {
      expect(await ended, errors()).toEqual({ code: 0, signal: null })
      const [note, ...rest] = errors().split(/(?<=\n)/)
      expect(note).toMatch(/^ts-lean: lake build x y has waited 10 s for another build in \S+: process \d+, \/bin\/sh \S+lake\.sh build long *\. A time limit of this build runs on meanwhile\.\n$/)
      expect(rest.join("")).toBe(answer)
    }
    expect(await late.ended).toEqual({ code: 0, signal: null })
    expect(late.errors()).toBe(answer)
  })

  // The note named one that waits (gate of 2027-01-01): a lock that had gone meanwhile moved the place where the shell read on into the middle of a line.
  it("the list of locks changes while it is read: the one that holds is named, and not one that waits", () => {
    const [made, tools, locks] = [fresh("locked"), fresh("tools"), fresh("locks")]
    for (const each of [made, tools]) mkdirSync(each)
    const folder = realpathSync(made)
    const { ino } = statSync(folder) as unknown as { readonly ino: number }
    const open = openSync(folder, "r")
    const sleeper = () => sleeperIn("sleep", ["60"], { stdio: [open, "ignore", "ignore"] })
    const [holds, waits] = [sleeper(), sleeper()]
    try {
      const list = (first: string): string => [`${first} FLOCK ADVISORY WRITE ${holds.pid} 00:2b:${ino} 0 EOF`, `1: -> FLOCK ADVISORY WRITE ${waits.pid} 00:2b:${ino} 0 EOF`, ""].join("\n")
      writeFileSync(locks, list("1234:"))
      writeFileSync(`${locks}.later`, list("1:"))
      // The shell calls it between the two lines.
      writeFileSync(join(tools, "ls"), `#!/bin/sh\n[ "$1" = -di ] || cat '${locks}.later' > '${locks}'\nPATH=\${PATH#*:} exec ls "$@"\n`)
      chmod(join(tools, "ls"), 0o755)
      const { stdout, stderr } = spawnSync("/bin/sh", ["-c", `${HOLDS}\nholder=nobody\nholds '${locks}' '${folder}'\necho "$holder"`], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: { ...process.env, PATH: `${tools}:${process.env.PATH}` } })
      expect({ stdout, stderr }).toEqual({ stdout: `${folder}: process ${holds.pid}, sleep 60 \n`, stderr: "" })
      expect(readFileSync(locks, "utf8"), "the list changed meanwhile").toBe(list("1:"))
    } finally {
      for (const each of [holds, waits]) each.kill("SIGKILL")
      closeSync(open)
    }
  })
})

describe.each(DOORS)("lake itself notices nothing ($door)", { timeout: 60_000 }, ({ door, over }) => {
  const call = (lake: string, cwd = dir): readonly (readonly [string, () => Promise<Awaited<ReturnType<LeanToolchain["build"]>>>])[] => {
    const lean = over({ path: lake, source: "TSL_LAKE" })
    return [["build", async () => lean.build(cwd, ["a b", "$c"])], ["buildAsync", () => lean.buildAsync!(cwd, ["a b", "$c"])]]
  }
  if (door === "index.ts") it("it is a child of this process, no shell between them, with its arguments and no descriptor but the lock of the build", async () => {
    const lake = fakeLake(`#!/bin/sh\necho "parent $PPID"\nprintf '<%s>' "$@"\necho\n${DESCRIPTORS}exit 0\n`)
    for (const [name, build] of call(lake)) expect(await build(), name).toEqual({ exit: 0, diagnostics: [], lines: [`parent ${host.pid}`, "<build><a b><$c>", ...lockOf(dir)] })
  })
  it("it gets its arguments, and no descriptor but the lock of the build", async () => {
    const lake = fakeLake(`#!/bin/sh\nprintf '<%s>' "$@"\necho\n${DESCRIPTORS}exit 0\n`)
    for (const [name, build] of call(lake)) expect(await build(), name).toEqual({ exit: 0, diagnostics: [], lines: ["<build><a b><$c>", ...lockOf(dir)] })
  })
  it("a signal still ends it, PIPE included, and the call says which", async () => {
    for (const signal of ["PIPE", "TERM"]) {
      for (const [name, build] of call(fakeLake(`#!/bin/sh\nkill -s ${signal} $$\necho survived\n`))) {
        await expect(build(), name).rejects.toThrow(door === "index.ts" ? `lake was terminated by SIG${signal}` : `ended by signal ${signal === "PIPE" ? 13 : 15} `)
      }
    }
  })
  it("a code above 128 is no answer: the call throws, with the end of what was printed; 128 is one", async () => {
    for (const [exit, signal] of [[129, 1], [134, 6], [137, 9], [139, 11], [255, 127]]) {
      for (const [name, build] of call(fakeLake(`#!/bin/sh\necho "P.lean:1:0: error: no"\necho late >&2\nexit ${exit}\n`))) {
        const error = await build().then(() => null, (e: unknown) => e as Error)
        expect(error, `${name} ${exit}`).toBeInstanceOf(LeanToolchainError)
        expect(error!.message).toContain(`ended by signal ${signal} (exit code ${exit}), after it printed:\nP.lean:1:0: error: no\nlate\n`)
      }
    }
    for (const [name, build] of call(fakeLake("#!/bin/sh\nexit 128\n"))) expect(await build(), name).toEqual({ exit: 128, diagnostics: [], lines: [] })
  })
  it("so it is when only the lean that lake runs is killed, and for elaborate and version", () => {
    const lean = over({ path: withLean(fakeLake("#!/bin/sh\nsh -c 'kill -9 $$'\nexit $?\n")), source: "TSL_LAKE" })
    const program = { name: "P", file: "P.lean", text: "" }
    for (const ask of [() => lean.build(dir, []), () => lean.elaborate(dir, program), () => lean.version(dir)]) expect(ask).toThrow(/ended by signal 9 \(exit code 137\)/)
  })
  it("a lake that ran and ended with 69, 126 or 127 is an answer, not a failed start", async () => {
    for (const exit of [69, 126, 127]) {
      for (const [name, build] of call(fakeLake(`#!/bin/sh\n[ "$1" = --version ] && exit 0\necho ran\nexit ${exit}\n`))) expect(await build(), name).toEqual({ exit, diagnostics: [], lines: ["ran"] })
    }
  })
  it("the same when that lake does not answer the question whether it can be started", async () => {
    for (const [name, build] of call(fakeLake(`#!/bin/sh\n[ "$1" = --version ] && exec sleep 1000\nexit 127\n`))) expect(await build(), name).toEqual({ exit: 127, diagnostics: [], lines: [] })
  })
  it("a lake that cannot be started is an error that names it, with the system's reason", async () => {
    const plain = fresh("not-executable")
    writeFileSync(plain, "")
    const missing = fresh("missing")
    for (const [lake, cwd, reason] of [
      [missing, dir, `${missing} ENOENT`],
      [plain, dir, `${plain} EACCES`],
      [fakeLake("#!/nonexistent/interpreter\n"), dir, "ENOENT"],
      [fakeLake("#!/bin/sh\n"), join(dir, "no-such-directory"), "ENOENT"],
    ] as const) {
      for (const [name, build] of call(lake, cwd)) {
        const error = await build().then(() => null, (e: unknown) => e as Error)
        expect(error, `${name} ${lake}`).toBeInstanceOf(LeanToolchainError)
        expect(error!.message).toContain("could not run lake: ")
        expect(error!.message).toContain(reason)
        expect(error!.message).toContain(lake)
        expect(error!.message).not.toContain("/bin/sh")
      }
    }
  })
  it("what lake leaves in its process group when it ends is killed", async () => {
    const pids = pidFile()
    // What the first build left holds its lock until it is gone. A second build that comes before that asks lake `--no-build` first, and that builds nothing.
    const lake = fakeLake(`#!/bin/sh\n[ "$2" = --no-build ] && exit 3\nsleep 1000 < /dev/null > /dev/null 2>&1 &\necho $! >> ${pids}\n`)
    const lean = door === "index.ts" ? processToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 600_000 }) : over({ path: lake, source: "TSL_LAKE" })
    expect(lean.build(dir, []).exit).toBe(0)
    expect((await lean.buildAsync!(dir, [])).exit).toBe(0)
    expect(pidsOf(pids)).toHaveLength(2)
    await gone(pidsOf(pids))
  })
})

describe("the door for one start (start.ts)", { timeout: 60_000 }, () => {
  const deaf = (pids: string): string => fakeLake(`#!/bin/sh\ntrap '' TERM\n/bin/sh -c 'echo $$ >> ${pids}; while :; do :; done' &\necho $$ >> ${pids}\nwhile :; do :; done\n`)
  it("SIGKILL of the parent ends also what ignores SIGTERM", async () => {
    const pids = pidFile()
    const { child, ended, errors } = parent([programOf(DOORS[1], deaf(pids), DOORS[1].unlimited, `lean.build(cwd, [])`)])
    try {
      await vi.waitFor(() => expect(pidsOf(pids), errors()).toHaveLength(2), { timeout: 30_000, interval: 20 })
      child.kill("SIGKILL")
      await ended
      await gone(pidsOf(pids))
    } finally {
      child.kill("SIGKILL")
    }
  })
  it("a lean that holds the output of a lake that is gone ends at once, and lake's answer arrives", async () => {
    const pids = pidFile()
    const lake = fakeLake(`#!/bin/sh\n/bin/sh -c 'echo $$ >> ${pids}; while :; do :; done' &\nwhile [ ! -s ${pids} ]; do :; done\necho answer\nexit 3\n`)
    // The limit is only for a fault: the call would wait for the output as long as it is open.
    const lean = boundedToolchain({ path: lake, source: "TSL_LAKE" }, { timeoutMs: 20_000 })
    const answer = { exit: 3, diagnostics: [], lines: ["answer"] }
    expect(lean.build(dir, [])).toEqual(answer)
    expect(await lean.buildAsync!(dir, [])).toEqual(answer)
    expect(pidsOf(pids).length).toBeGreaterThan(0)
    await gone(pidsOf(pids))
  })
  // T-P6-516: the `timeout` of Ubuntu 26.04 answers 143 when it gets SIGTERM itself, and no check on GitHub came to its end.
  it("the code of lake arrives where `timeout` is not GNU's", async () => {
    const programs = mkdtempSync(join(dir, "programs-"))
    writeFileSync(join(programs, "timeout"), `#!/bin/sh\ntrap 'exit 143' TERM\nshift\n"$@" &\nwait $!\nexit $?\n`)
    chmod(join(programs, "timeout"), 0o755)
    const lake = fakeLake("#!/bin/sh\necho answer\nexit 3\n")
    const { ended, errors } = parent([programOf(DOORS[1], lake, DOORS[1].unlimited, `console.error(JSON.stringify([lean.build(cwd, []), await lean.buildAsync(cwd, [])]))`)], { env: { PATH: programs } })
    expect(await ended, errors()).toEqual({ code: 0, signal: null })
    const answer = { exit: 3, diagnostics: [], lines: ["answer"] }
    expect(JSON.parse(errors())).toEqual([answer, answer])
  })
  /** The processes of the machine, those of other runs too. */
  const everyProcess = (): string => execFileSync("ps", ["-eo", "pgid=,stat=,args="], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" } as { readonly encoding: "utf8" })
  /** The processes of a group with their commands. */
  const membersOf = (group: number, all = everyProcess()): string[] =>
    all.split("\n").map((line) => line.trim().split(/\s+/)).filter(([pgid, stat]) => Number(pgid) === group && !stat!.startsWith("Z")).map(([, , ...args]) => args.join(" "))
  // T-P6-823: no other process changes what the rows below see, so a record of this file holds on a machine where others run.
  it("the members of a group are the same whoever else runs", () => {
    const ours = "  700 S    sleep 605\n  700 Z    [lake] <defunct>\n"
    const others = "    1 Ss   /sbin/init\n 7001 S    sleep 605\n   70 R    sleep 605\n  701 S    sh 700\n"
    expect(membersOf(700, ours)).toEqual(["sleep 605"])
    expect(membersOf(700, `${others}${ours}${others}`)).toEqual(["sleep 605"])
    expect(membersOf(700, others)).toEqual([])
  })
  it("the limit is a `sleep` in the group of lake, and nothing of the group is left when lake has ended", async () => {
    const [pids, go] = [pidFile(), fresh("go")]
    const lean = boundedToolchain({ path: fakeLake(`#!/bin/sh\necho "$PPID $$" >> ${pids}\nuntil [ -e ${go} ]; do sleep 0.1; done\n`), source: "TSL_LAKE" }, { timeoutMs: 600_000 })
    const built = lean.buildAsync!(dir, [])
    await vi.waitFor(() => expect(pidsOf(pids)).toHaveLength(2), { timeout: 30_000, interval: 20 })
    const group = pidsOf(pids)[0]!
    await vi.waitFor(() => expect(membersOf(group)).toContainEqual(expect.stringMatching(/sleep 605$/)), { timeout: 30_000, interval: 50 })
    writeFileSync(go, "")
    expect((await built).exit).toBe(0)
    await vi.waitFor(() => expect(membersOf(group)).toEqual([]), { timeout: 5000, interval: 50 })
  })
  it("the limit holds also when the shell before lake was killed and the parent is stopped", async () => {
    const pids = pidFile()
    const lake = fakeLake(`#!/bin/sh\ntrap '' TERM\necho "$PPID $$" >> ${pids}\nwhile :; do :; done\n`)
    // Long enough that the parent is stopped before its own limit, also on a busy machine.
    const { child, errors } = parent([programOf(DOORS[1], lake, "{ timeoutMs: 5000 }", `lean.build(cwd, [])`)])
    try {
      await vi.waitFor(() => expect(pidsOf(pids), errors()).toHaveLength(2), { timeout: 30_000, interval: 5 })
      const [shell, own] = pidsOf(pids) as [number, number]
      host.kill(child.pid, "SIGSTOP")
      host.kill(shell, "SIGKILL")
      expect(running(own)).toBe(true)
      await vi.waitFor(() => expect(running(own)).toBe(false), { timeout: 20_000, interval: 100 })
      expect(membersOf(shell)).toEqual([])
    } finally {
      child.kill("SIGKILL")
    }
  })
  it("the limit holds also while the parent is stopped", async () => {
    const pids = pidFile()
    const { child, errors } = parent([programOf(DOORS[1], deaf(pids), "{ timeoutMs: 1000 }", `lean.build(cwd, [])`)])
    try {
      await vi.waitFor(() => expect(pidsOf(pids), errors()).toHaveLength(2), { timeout: 30_000, interval: 5 })
      host.kill(child.pid, "SIGSTOP")
      expect(pidsOf(pids).filter(running)).toHaveLength(2)
      await vi.waitFor(() => expect(pidsOf(pids).filter(running)).toEqual([]), { timeout: 20_000, interval: 100 })
      expect(running(child.pid)).toBe(true)
    } finally {
      child.kill("SIGKILL")
    }
  })
})

describe("drt --jobs", { timeout: 120_000 }, () => {
  it("SIGKILL of the command: the shard that has the work and its busy oracle are gone", async () => {
    const pids = pidFile()
    const oracle = script("oracle", `#!/bin/sh\nread -r line\necho "$$ $PPID" >> ${pids}\nwhile :; do :; done\n`)
    const { child, ended, errors } = parent([join(REPO, "packages/cli/src/main.ts"), "drt", "--root", REPO, "--out", fresh("reports"), "--oracle", oracle, "--jobs", "2", "--timeout", "600000", "--only", "v:apps/predicate-tree.ts"])
    try {
      await vi.waitFor(() => expect(pidsOf(pids), errors()).toHaveLength(2), { timeout: 90_000, interval: 50 })
      const [, shard] = pidsOf(pids)
      expect(shard).not.toBe(child.pid)
      child.kill("SIGKILL")
      expect(await ended).toEqual({ code: null, signal: "SIGKILL" })
      await gone(pidsOf(pids))
    } finally {
      child.kill("SIGKILL")
    }
  })
})
