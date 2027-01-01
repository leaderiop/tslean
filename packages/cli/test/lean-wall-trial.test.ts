import { spawn as nodeSpawn, spawnSync } from "node:child_process"
import { chmodSync, closeSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs"
import { arch, homedir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { NoWall, Wall } from "../src/lean/index.ts"
import { handedOn, withNothingElse } from "../src/lean/adapter.ts"
import { FORBIDDEN, likelyCause, openWall } from "../src/lean/wall.ts"
import type { Walled } from "../src/lean/wall.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { ENV, REPO, exists, removeScratch } from "./support/verify-run.ts"
import { folder, instead, put } from "./support/walled-library.ts"

/* T-P6-472: the wall itself. No row needs Lean, so the file runs on a machine without it. What `verify` does with the wall is in lean-wall.test.ts. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

interface Started {
  readonly pid?: number
  kill(signal: "SIGKILL"): void
  on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
}
type Descriptors = readonly (number | "pipe" | "ignore")[]
const startWith = nodeSpawn as unknown as (path: string, args: readonly string[], options: { readonly env?: Readonly<Record<string, string>>; readonly detached?: true; readonly stdio: Descriptors }) => Started
/** A program without input and output. As every call of `verify`, it gets nothing of what the runner of the tests was started with. */
const spawn = (path: string, args: readonly string[], options: { readonly env?: Readonly<Record<string, string>>; readonly detached?: true }): Started =>
  withNothingElse([], (fds) => startWith(path, args, { ...options, stdio: ["ignore", "ignore", "ignore", ...fds] }))
/** Runs it with `fds` from 3 on. What ends in any other way than by itself is an error. */
type StartSync = (path: string, args: readonly string[], options: { readonly env: Readonly<Record<string, string>>; readonly encoding: "utf8"; readonly timeout: number; readonly killSignal: "SIGKILL"; readonly stdio: Descriptors }) =>
  { readonly status: number | null; readonly stdout: string; readonly stderr: string; readonly error?: Error }
interface Said {
  readonly exit: number
  readonly output: string
  readonly stdout: string
}
const runWith = ({ path, args, env }: Walled, fds: Descriptors, timeout = 100_000): Said => {
  const { status, stdout, stderr, error } = (spawnSync as unknown as StartSync)(path, args, { env, encoding: "utf8", timeout, killSignal: "SIGKILL", stdio: ["pipe", "pipe", "pipe", ...fds] })
  if (status === null) throw error ?? new Error(`${path} was ended by a signal`)
  return { exit: status, output: stdout + stderr, stdout }
}
const run = (each: Walled): Said => withNothingElse([], (fds) => runWith(each, fds))
const open = (reads: readonly string[] = []): Wall => {
  const wall = openWall({ reads, run })
  if (!("start" in wall)) throw new Error(wall.reason)
  return wall
}
/** What `ls -l` of a folder of descriptors says: each number, and where it leads, with `-` for a pipe or a socket. */
const openIn = (listed: string): readonly string[] => [...listed.matchAll(/(\d+) -> (.*)/g)].map(([, number, what]) => `${number} ${what!.replace(/^(?:socket|pipe):.*/, "-")}`)
/** Runs `script` behind a wall; its output. */
const behind = (script: string, { reads = [], writes = [folder()], env = {} }: { readonly reads?: readonly string[]; readonly writes?: readonly string[]; readonly env?: Readonly<Record<string, string>> } = {}): string => {
  const wall = open()
  try {
    return run(wall.start("/bin/sh", ["-c", script], { cwd: writes[0]!, reads, writes, env })).stdout.trim()
  } finally {
    wall.close()
  }
}
describe("the wall", () => {
  const GIVEN = "was started with descriptors that go on to each program, as GitHub does it"
  it(`this file ${GIVEN}`, ({ skip }) => {
    skip(handedOn().length === 0)
    expect(handedOn().length).toBeGreaterThan(0)
  })
  // Without the rows that end programs at many moments, which are the slow ones, and without this one.
  it.skipIf(handedOn().length > 0)("the rows hold as well where the runner of the tests hands on what it has open", { timeout: 400_000 }, () => {
    const fds = Array.from({ length: 143 }, (_, i) => ([142, 145].includes(i + 3) ? "pipe" as const : "ignore" as const))
    const args = [join(REPO, "node_modules/vitest/vitest.mjs"), "run", "packages/cli/test/lean-wall-trial.test.ts", "--root", REPO, "--reporter", "verbose", "-t", "^(?!.*(?: ends when |the rows hold as well))"]
    const { exit, stdout } = runWith({ path: process.execPath, args, env: { ...ENV, NO_COLOR: "1" } as Record<string, string> }, fds, 380_000)
    expect(stdout.match(/^.*(?:×|FAIL).*$/gm) ?? []).toEqual([])
    expect(exit).toBe(0)
    expect(stdout).toMatch(new RegExp(`✓.*${GIVEN}`))
  })

  it("shows only what it is given: no variable, no home, no temporary file of others, no service, no network, no process, no terminal", () => {
    const [shown, hidden] = [folder(), folder()]
    put(shown, { a: "A" })
    put(hidden, { b: "B" })
    vi.stubEnv("TSL_SECRET", "s3cret")
    const name = `tsl-row-${shown.split("-").at(-1)!}`
    const seen = behind(`
      echo "env $(env | cut -d= -f1 | sort | tr '\\n' ' ')"
      echo "home $HOME $(ls -A "$HOME" | wc -l)"
      echo "tmp $(find /tmp -mindepth 1 -maxdepth 3 | grep -v -e '/tsl-walled-' -e '^/tmp/tr[0-9][^/]*$' -e '^/tmp/tr[0-9][^/]*/t$' | wc -l)"
      echo "run $(ls -A /run /var /root /srv /mnt /opt /sys 2>/dev/null | wc -l)"
      echo "net $(tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d ' ' | tr '\\n' ' ')"
      echo "keys $(cat /proc/keys | wc -c)"
      echo "pids $(ls /proc | grep -c '^[0-9]')"
      read -r pid name state parent group session rest < /proc/self/stat; echo "session $session"
      echo "secret $(cat /proc/[0-9]*/environ 2>/dev/null | tr '\\0' '\\n' | grep -c s3cret)"
      echo "a $(cat '${shown}/a') b $(cat '${hidden}/b' 2>/dev/null)"
      cd /; for each in *; do [ -d "$each" ] && (: > "$each/${name}"); done 2>/dev/null; ls -d /*/${name}`, { reads: [shown], env: { GIVEN: "1" } }).split("\n")
    expect(seen[0]).toMatch(/^env GIVEN HOME LANG (?:OLDPWD )?PATH PWD (?:SHLVL )?TMPDIR (?:_ )?$/)
    expect(seen.slice(1, 6)).toEqual(["home /home/build 0", "tmp 0", "run 0", "net lo ", "keys 0"])
    expect(Number(seen[6]!.split(" ")[1])).toBeLessThan(10)
    // 0 is a session from outside: with it a program behind the wall could type into the terminal of the one who called.
    expect(seen[7]).toMatch(/^session [1-9]/)
    // `/dev` and `/tmp` are of the wall alone, and gone with it.
    expect(seen.slice(8)).toEqual(["secret 0", "a A b ", `/dev/${name}`, `/tmp/${name}`])
    expect(["/dev", "/tmp"].filter((dir) => runCommand("test", ["-e", `${dir}/${name}`]).code === 0)).toEqual([])
  })

  it("lets a call write into its own folders only; one of them can lie in a folder that is only read", () => {
    const outer = folder()
    put(outer, { "ours/a": "ours", "theirs/.lake/b": "" })
    const said = behind("cd ../..; echo x > ours/a; rm -f ours/a; echo x > new; mv theirs gone; ln -s ../../ours/a theirs/.lake/link; echo x > theirs/.lake/link; echo x > theirs/.lake/c; echo end", { reads: [outer], writes: [join(outer, "theirs/.lake")] })
    expect(said).toBe("end")
    expect([readFileSync(join(outer, "ours/a"), "utf8"), readdirSync(outer).sort(), readFileSync(join(outer, "theirs/.lake/c"), "utf8")]).toEqual(["ours", ["ours", "theirs"], "x\n"])
  })

  it.each(["a b", "a:b", "a,b", "a\\b", "a=b", "$(touch x)", "ä'\"", "-a"])("a folder whose name is %s", (name) => {
    const dir = join(folder(), name)
    mkdirSync(dir)
    behind("echo x > here", { writes: [dir] })
    expect(readdirSync(dir)).toEqual(["here"])
  })

  it("a program with a `=` in its path is started, and is no variable", () => {
    const dir = join(folder(), "a=b")
    put(dir, { it: "#!/bin/sh\necho started\n" })
    chmodSync(join(dir, "it"), 0o755)
    const wall = open([dir])
    expect(run(wall.start(join(dir, "it"), [], { cwd: dir }))).toMatchObject({ exit: 0, output: "started\n" })
    wall.close()
  })

  it("leaves no process behind, not one with a session of its own", async () => {
    const dir = folder()
    // It ends by itself after a minute, whatever happens.
    const said = behind("setsid sh -c 'i=0; while [ $i -lt 600 ]; do echo x >> beat; sleep 0.1; i=$((i+1)); done' >/dev/null 2>&1 &\nwhile [ ! -e beat ]; do sleep 0.05; done; echo begun", { writes: [dir] })
    expect(said).toBe("begun")
    const size = (): number => readFileSync(join(dir, "beat"), "utf8").length
    const before = size()
    await new Promise((done) => setTimeout(done, 1000))
    expect(size()).toBe(before)
  })

  it("the program is the first process of its own, with no environment but the given one, and nothing writes once its end is told", () => {
    const dir = folder()
    expect(behind("tr '\\0' '\\n' < /proc/1/environ | grep -v '^PWD=/' | cut -d= -f1 | sort | tr '\\n' ' '; tr '\\0' ' ' < /proc/1/cmdline | cut -d' ' -f1; grep '^PWD=' /proc/1/environ -c", { writes: [dir] }).split("\n")[0]).toBe("HOME LANG PATH TMPDIR /bin/sh")
    const size = (): number => readdirSync(dir).reduce((sum, name) => sum + readFileSync(join(dir, name), "utf8").length, 0)
    for (let i = 0; i < 10; i += 1) {
      behind("for k in 1 2 3 4 5 6 7 8; do setsid sh -c 'while :; do echo x; done' > w$k 2>/dev/null & done; sleep 0.1; echo end", { writes: [dir] })
      const before = size()
      runCommand("sleep", ["0.05"])
      expect(size()).toBe(before)
    }
  })

  const refusal = (reads: readonly string[] = []): string => (openWall({ reads, run }) as NoWall).reason
  const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
  /** Writes a letter each tenth of a second, in a session of its own too, and ends by itself after 15 s, whatever happens. */
  const BEATS = "for k in 1 2; do setsid sh -c 'i=0; while [ $i -lt 150 ]; do echo x >> beat; sleep 0.1; i=$((i+1)); done' >/dev/null 2>&1 & done; wait"
  const beats = (dir: string): number => exists(join(dir, "beat")) ? readFileSync(join(dir, "beat"), "utf8").length : 0
  /** How many of these folders still get letters. */
  const goOn = async (dirs: readonly string[]): Promise<number> => {
    await pause(500)
    const before = dirs.map(beats)
    await pause(1000)
    return dirs.filter((dir, i) => beats(dir) > before[i]!).length
  }
  /** The folder of a wall itself. */
  const own = (wall: Wall): string => dirname(wall.start("/bin/true", [], { cwd: "/" }).args.find((arg) => arg.endsWith("/filter"))!)
  /** The processes, but this one, that have a file below `dir` open, also one without a name any more, as the pipe of a call: what is left of it. */
  const left = (dir: string): readonly string[] => readdirSync("/proc").filter((pid) => /^\d+$/.test(pid) && Number(pid) !== process.pid).filter((pid) => {
    try {
      return readdirSync(`/proc/${pid}/fd`).some((fd) => readlinkSync(`/proc/${pid}/fd/${fd}`).startsWith(`${dir}/`))
    } catch {
      return false // It ended meanwhile, or is another user's.
    }
  })
  /** Starts a call and kills it after `ms`: itself, the group that it leads (as `verify` does at its limit), or the one who waits for it. */
  const killedAfter = async ({ path, args, env }: Walled, ms: number, whom: "call" | "group"): Promise<void> => {
    const child = spawn(path, args, { env, detached: true })
    const ended = new Promise<void>((done) => child.on("exit", () => done()))
    await pause(ms)
    process.kill(whom === "group" ? -child.pid! : child.pid!, "SIGKILL")
    await ended
  }
  it.each(["call", "group"] as const)("ends when the %s is killed while it runs, each of ten times", { timeout: 120_000 }, async (whom) => {
    const wall = open()
    const dirs = Array.from({ length: 10 }, folder)
    await Promise.all(dirs.map(async (dir) => {
      const child = wall.start("/bin/sh", ["-c", BEATS], { cwd: dir, writes: [dir] })
      const call = spawn(child.path, child.args, { env: child.env, detached: true })
      const ended = new Promise<void>((done) => call.on("exit", () => done()))
      for (let i = 0; i < 600 && beats(dir) === 0; i += 1) await pause(50)
      process.kill(whom === "group" ? -call.pid! : call.pid!, "SIGKILL")
      await ended
    }))
    expect(dirs.filter((dir) => beats(dir) === 0)).toEqual([])
    expect(await goOn(dirs)).toBe(0)
    expect(left(own(wall))).toEqual([])
    wall.close()
  })

  it("ends when the call is killed while the wall is made, at 30 moments", { timeout: 120_000 }, async () => {
    const wall = open()
    const begin = performance.now()
    const first = folder()
    run(wall.start("/bin/sh", ["-c", "echo x > beat"], { cwd: first, writes: [first] }))
    const whole = performance.now() - begin
    const dirs: string[] = []
    for (let i = 1; i <= 30; i += 1) {
      const dir = folder()
      dirs.push(dir)
      await killedAfter(wall.start("/bin/sh", ["-c", BEATS], { cwd: dir, writes: [dir] }), whole * i / 20, i % 2 === 0 ? "call" : "group")
    }
    // Some were killed before the program began and some after.
    expect(dirs.filter((dir) => beats(dir) > 0).length).toBeGreaterThan(0)
    expect(await goOn(dirs)).toBe(0)
    expect(left(own(wall))).toEqual([])
    wall.close()
  })

  it("ends when the process that waits for the call is killed while the wall is made, at 30 moments", { timeout: 180_000 }, async () => {
    const source = (name: string): string => JSON.stringify(new URL(`../src/lean/${name}.ts`, import.meta.url).href)
    /** Starts a call as `verify` does, on the list of its watchdog, and kills itself. */
    const caller = `const { openWall } = await import(${source("wall")}); const { watchedCommand } = await import(${source("helper-watch")})
      const { withNothingElse } = await import(${source("adapter")})
      const { spawn, spawnSync } = await import("node:child_process")
      const wall = openWall({ reads: [], run: ({ path, args, env }) => { const r = withNothingElse([], (fds) => spawnSync(path, args, { env, encoding: "utf8", stdio: ["pipe", "pipe", "pipe", ...fds] })); return { exit: r.status, output: r.stdout + r.stderr } } })
      if (!("start" in wall)) throw new Error(wall.reason)
      const [dir, script, part] = process.argv.slice(1)
      const call = (script) => { const { path, args, env } = wall.start("/bin/sh", ["-c", script], { cwd: dir, writes: [dir] }); const on = watchedCommand(path, args); return (start) => withNothingElse([on.fd], (fds) => start(on.command, on.args, { env, detached: true, stdio: ["ignore", "ignore", "ignore", ...fds] })) }
      const begin = performance.now(); call("exit 0")(spawnSync); const whole = performance.now() - begin
      call(script)(spawn); setTimeout(() => process.kill(process.pid, "SIGKILL"), whole * part)`
    const temporary = folder()
    const dirs: string[] = []
    for (let i = 1; i <= 30; i += 1) {
      const dir = folder()
      dirs.push(dir)
      const child = spawn(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", caller, dir, BEATS, String(i / 20)], { env: { ...ENV, TMPDIR: temporary } as Record<string, string> })
      expect(await new Promise((done) => child.on("exit", (_, signal) => done(signal)))).toBe("SIGKILL")
    }
    expect(dirs.filter((dir) => beats(dir) > 0).length).toBeGreaterThan(0)
    expect(await goOn(dirs)).toBe(0)
    expect(left(temporary)).toEqual([])
  })

  /** Ends the script unless it is in another process namespace than this test: what follows ends every process that it can reach, and without
   * a namespace of its own these would be all of the user. */
  const ONLY_INSIDE = `here=$(readlink /proc/$$/ns/pid); case $here in "${readlinkSync("/proc/self/ns/pid")}") exit 9;; pid:*) ;; *) exit 9;; esac`
  it("a script that ends all that it can reach refuses to run outside", () => {
    expect(runCommand("/bin/sh", ["-c", `${ONLY_INSIDE}; echo it went on`])).toMatchObject({ code: 9, stdout: "" })
  })
  it("a program that wants to go on finds nothing that it could hold: no descriptor, and no process but its own", { timeout: 60_000 }, async () => {
    const dir = folder()
    const wall = open()
    const { path, args, env } = wall.start("/bin/sh", ["-c", `${ONLY_INSIDE}
      trap '' HUP INT TERM PIPE
      sh -c 'ls -l /proc/1/fd > fds'; ls /proc | grep -c '^[0-9]' > seen
      for f in /proc/[0-9]*/fd/*; do (exec 3<>"$f" 4<"$f" && sleep 15) & done 2>/dev/null
      kill -KILL -1; nsenter --target 1 --pid true 2>/dev/null; ${BEATS}`], { cwd: dir, writes: [dir] })
    const call = spawn(path, args, { env, detached: true })
    const ended = new Promise<void>((done) => call.on("exit", () => done()))
    for (let i = 0; i < 400 && beats(dir) === 0; i += 1) await pause(50)
    expect(beats(dir)).toBeGreaterThan(0)
    call.kill("SIGKILL")
    await ended
    // Another shell writes the list: `dash`, the `sh` of Ubuntu, keeps a copy of its output as descriptor 10 while it redirects it.
    expect(openIn(readFileSync(join(dir, "fds"), "utf8"))).toEqual(["0 /dev/null", "1 /dev/null", "2 /dev/null"])
    expect(Number(readFileSync(join(dir, "seen"), "utf8"))).toBeLessThan(6)
    expect(await goOn([dir])).toBe(0)
    wall.close()
  })

  describe("what the caller has open", () => {
    const perl = ["/usr/bin/perl", "/bin/perl"].find((path) => exists(path))
    const secret = (): string => {
      const dir = folder()
      put(dir, { secret: "s3cret" })
      return join(dir, "secret")
    }
    // No pipe and no folder of the shell itself: it stays the first process, and `ls` is another one.
    const OPEN = "ls -l /proc/1/fd; exit 0"
    it.each([[20], [1234], [20, 21, 1234]])("is not open behind it: %s", (...numbers) => {
      const file = secret()
      // A process of its own, which is started with the file open. It makes a wall and says what is open behind it.
      const code = `const { withNothingElse } = await import(${JSON.stringify(new URL("../src/lean/adapter.ts", import.meta.url).href)}); const { openWall } = await import(${JSON.stringify(new URL("../src/lean/wall.ts", import.meta.url).href)})
        const { spawnSync } = await import("node:child_process")
        const plain = (fds) => ({ path, args, env }) => { const r = spawnSync(path, args, { env, encoding: "utf8", stdio: ["pipe", "pipe", "pipe", ...fds] }); return { exit: r.status, output: r.stdout + r.stderr } }
        const run = (each) => withNothingElse([], (fds) => plain(fds)(each))
        console.log(openWall({ reads: [], run: plain([]) }).reason)
        const wall = openWall({ reads: [], run }); console.log(run(wall.start("/bin/sh", ["-c", process.argv[1]], { cwd: "/" })).output); wall.close()`
      const fd = openSync(file, "r+")
      try {
        const fds = Array.from({ length: Math.max(...numbers) - 2 }, (_, i) => (numbers.includes(i + 3) ? fd : "ignore" as const))
        // It has these numbers alone, without what the runner of the tests was started with.
        const { exit, output } = withNothingElse(fds, (alone) => runWith({ path: process.execPath, args: ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", code, OPEN], env: ENV as Record<string, string> }, alone))
        const forgotten = output.split("\n")[0]
        // One who hands it on all the same has no wall.
        expect(forgotten).toMatch(/^the system refused it \(exit code 255\): the program behind the wall would get descriptor (?:20|1234) of the caller$/)
        expect([exit, openIn(output)]).toEqual([0, ["0 -", "1 -", "2 -"]])
      } finally {
        closeSync(fd)
      }
    })

    it.skipIf(perl === undefined)("its terminal is not there", () => {
      const ask = '[ -t 0 ] || [ -t 1 ] || [ -t 2 ] && echo "open"; (: < /dev/tty) 2>/dev/null && echo "by its name"; echo "asked"'
      // Without `detached`, as the calls of `verify` that wait: the program is in the session of the terminal until the wall gives it one.
      const code = `const { openWall } = await import(${JSON.stringify(new URL("../src/lean/wall.ts", import.meta.url).href)}); const { withNothingElse } = await import(${JSON.stringify(new URL("../src/lean/adapter.ts", import.meta.url).href)})
        const { spawnSync } = await import("node:child_process")
        const run = ({ path, args, env }) => withNothingElse([], (fds) => { const r = spawnSync(path, args, { env, encoding: "utf8", stdio: ["pipe", "pipe", "pipe", ...fds] }); return { exit: r.status, output: r.stdout + r.stderr } })
        const wall = openWall({ reads: [], run }); const ask = ["/bin/sh", ["-c", process.argv[1]]]
        console.log(JSON.stringify([run({ path: ask[0], args: ask[1], env: {} }).output, run(wall.start(...ask, { cwd: "/" })).output])); wall.close()`
      // Makes a terminal (TIOCSPTLCK, TIOCGPTN), and starts the command in a session of its own with it (TIOCSCTTY).
      const { exit, output } = run({ path: perl!, args: ["-MPOSIX", "-e", `open(my $m, "+<", "/dev/ptmx") or die "no terminal: $!"; my $n = pack("i", 0); ioctl($m, 0x40045431, $n) or die; ioctl($m, 0x80045430, $n) or die; $n = unpack("i", $n);
        my $pid = fork(); if (!$pid) { POSIX::setsid(); open(my $s, "+<", "/dev/pts/$n") or die; ioctl($s, 0x540E, 0) or die; POSIX::dup2(fileno($s), $_) for 0 .. 2; close($s); close($m); exec { $ARGV[0] } @ARGV }
        while (sysread($m, my $said, 4096)) { print $said } waitpid($pid, 0); exit($? >> 8)`, process.execPath, "--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", code, ask], env: ENV as Record<string, string> })
      expect([exit, JSON.parse(output)]).toEqual([0, ["by its name\nasked\n", "asked\n"]])
    })

    it.each([[5, "<"], [5, ">>"], [0, "<"], [1, ">>"], [2, ">>"]] as const)("is looked for once more just before the program starts: descriptor %i", (number, how) => {
      const file = secret()
      instead(`exec ${number}${how}'${file}'; exec /usr/bin/bwrap "$@"`)
      // What it says goes to descriptor 2, so where that is the file nothing is heard.
      expect(refusal()).toBe(`the system refused it (exit code 255): ${number === 2 ? "" : `behind the wall descriptor ${number} is open: ${file}`}`)
    })
  })

  it("is none where nothing would end the program behind it, and says what is missing", () => {
    const at = folder()
    const asked = (name: string, script: string): string => {
      put(at, { [name]: `#!/bin/sh\n${script}\n` })
      chmodSync(join(at, name), 0o755)
      vi.stubEnv("PATH", `${at}:${ENV.PATH}`)
      const said = refusal()
      rmSync(join(at, name))
      vi.unstubAllEnvs()
      return said
    }
    expect(asked("nsenter", "echo 'nsenter: reassociate to namespace failed: Operation not permitted' >&2; exit 1")).toBe("the system refused it (exit code 1): nsenter: reassociate to namespace failed: Operation not permitted")
    // Only the outer namespace is refused.
    expect(asked("bwrap", 'case "$*" in *" --info-fd 3 "*) echo "bwrap: no outer one" >&2; exit 1;; esac; exec /usr/bin/bwrap "$@"')).toBe("the system refused it (exit code 1): bwrap: no outer one")
    // It ends before the program behind the wall is started.
    expect(asked("bwrap", 'case "$*" in *" --info-fd 3 "*) /usr/bin/bwrap "$@" </dev/null;; *) exec /usr/bin/bwrap "$@";; esac')).toMatch(/^the system refused it \(exit code \d+\): /)
    // Without the program itself: this one is run where a file that is no program lies over it.
    const code = `const { openWall } = await import(${JSON.stringify(new URL("../src/lean/wall.ts", import.meta.url).href)}); console.log(openWall({ reads: [], run: () => { throw new Error("started") } }).reason)`
    const hidden = readdirSync("/usr/bin").includes("nsenter") ? "/usr/bin/nsenter" : "/bin/nsenter"
    const { stdout } = runCommand("/usr/bin/bwrap", ["--dev-bind", "/", "/", "--ro-bind", "/dev/null", hidden, process.execPath, "--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", code], { env: { ...ENV, PATH: "/usr/bin" } })
    expect(stdout.trim()).toBe("nothing would end the program behind it when the run is stopped: nsenter (packages util-linux and coreutils) not found")
  })

  const perl = ["/usr/bin/perl", "/bin/perl"].find((path) => exists(path))
  const machine = runCommand("uname", ["-m"]).stdout.trim()
  const noCalls = perl === undefined || !/^(?:x86_64|aarch64)$/.test(machine)
  it.skipIf(noCalls)("refuses the calls to the keyrings of the kernel, and no other", () => {
    const calls = machine === "x86_64" ? [248, 249, 250, 39] : [217, 218, 219, 172]
    // The last one asks for the number of the process.
    expect(behind(`exec ${perl} -e 'for my $n (${calls.join(",")}) { my $r = syscall($n, 0, 0, 0, 0, 0); print $r > 0 ? "yes " : 0 + $!, " " }'`)).toBe("1 1 1 yes")
  })

  /** A `bwrap` whose arguments, one on a line, `sed` changed before. When that changed nothing, the arguments are somewhere else now, and
   * the row would try the wall as it is: then the refusal says so. */
  const edited = (script: string): string => {
    const [given, list] = ["given", "list"].map((name) => join(folder(), name))
    return `cat <&8 > '${given}'; tr '\\0' '\\n' < '${given}' | sed '${script}' | tr '\\n' '\\0' > '${list}'; if cmp -s '${given}' '${list}'; then echo 'this row changed no argument' >&2; exit 1; fi; exec 8<'${list}'; exec /usr/bin/bwrap "$@"`
  }
  it("is none where `bwrap` does not do what it is asked, and says what is missing", () => {
    const real = "/usr/bin/bwrap"
    const cases: readonly (readonly [string, string])[] = [
      ["echo not allowed >&2; exit 1", "the system refused it (exit code 1): not allowed"],
      ["exit 0", "the system refused it (exit code 0)"],
      // It starts the program with no wall at all: what was open for `bwrap` is seen first. Then `bwrap` closes that, and shows all of the machine.
      ['while [ "$1" != -- ]; do shift; done; shift; exec "$@"', "behind the wall descriptor "],
      [`exec 8</dev/null 9<&-; exec ${real} --dev-bind / / "$@"`, "a folder that is only read could be written behind it"],
      [edited("s/^--ro-bind$/--bind/"), "a folder that is only read could be written behind it"],
      [edited("/^--unshare-all$/d"), "--as-pid-1 requires --unshare-pid"],
      [edited("/^--unshare-all$/d; /^--as-pid-1$/d"), "the program behind it is not in a namespace of its own (net)"],
      [edited("/^--as-pid-1$/d"), "the program behind it is not the first process there"],
      [`exec ${real} --share-net "$@"`, "is not in a namespace of its own"],
      [edited("/^--seccomp$/,/^9$/d"), "behind the wall descriptor 9 is open: "],
      [`exec 9<&-; ${edited("/^--seccomp$/,/^9$/d")}`, "the calls to the keyrings of the kernel are not refused behind it"],
    ]
    const reads = folder()
    for (const [script, reason] of cases) {
      instead(script)
      const said = refusal([reads])
      if (script.includes("--share-net")) {
        // The later option wins: all namespaces are unshared again, and the wall is a whole one.
        expect(openWall({ reads: [reads], run })).toHaveProperty("start")
      } else expect(said, script).toContain(reason)
    }
    expect(readdirSync(reads)).toEqual([])
  })

  /** Filters of calls for the kernel, as a file for `bwrap`: `[code, jump if true, jump if false, value]`. */
  const filterFile = (rules: readonly (readonly [number, number, number, number])[]): string => {
    const file = join(folder(), "filter")
    writeFileSync(file, Uint8Array.from(rules.flatMap(([code, yes, no, value]) => [code, 0, yes, no, value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24])))
    return file
  }
  const ALLOW = [0x06, 0, 0, 0x7fff0000] as const
  /** A `bwrap` that puts this filter in the place of ours. */
  const withFilter = (file: string): string => `exec 9<'${file}'; exec /usr/bin/bwrap "$@"`
  /** Runs what is asked under a filter of its own, as a container does. Not behind another `bwrap`: the AppArmor profile of Ubuntu 26.04 lets
   * nothing behind a wall make one. The calls are `prctl` with PR_SET_NO_NEW_PRIVS and with PR_SET_SECCOMP. */
  const under = (filter: string) => (each: Walled): ReturnType<typeof run> =>
    run({ path: perl!, args: ["-e", `my $prctl = ${machine === "x86_64" ? 157 : 167}; open(my $file, "<:raw", shift) or die; read($file, my $rules, 1 << 16); close($file);
      my $filter = pack("S x![P] P", length($rules) / 8, $rules);
      syscall($prctl, 38, 1, 0, 0, 0) == 0 && syscall($prctl, 22, 2, $filter, 0, 0) == 0 or die "no filter: $!"; exec { $ARGV[0] } @ARGV`, filter, each.path, ...each.args], env: each.env })
  /** The filter of the wall itself. */
  const ours = (): string => {
    const file = join(folder(), "filter")
    instead(`cat <&9 > '${file}'; exit 1`)
    refusal()
    vi.unstubAllEnvs()
    return file
  }

  it("is none where `bwrap` sets another filter than ours, which allows the calls", () => {
    instead(withFilter(filterFile([ALLOW])))
    expect(refusal()).toBe("the calls to the keyrings of the kernel are not refused behind it (add_key)")
  })

  it.skipIf(noCalls)("under a filter from outside, which refuses the calls or allows them, it is one; and when that one refuses them, ours is not missed", () => {
    const wallUnder = (filter: string): string => {
      const wall = openWall({ reads: [folder()], run: under(filter) })
      if (!("start" in wall)) return wall.reason
      wall.close()
      return "a wall"
    }
    const [refuses, allows] = [ours(), filterFile([ALLOW])]
    expect([refuses, allows].map(wallUnder)).toEqual(["a wall", "a wall"])
    instead(`exec 9<&-; ${edited("/^--seccomp$/,/^9$/d")}`)
    expect([refuses, allows].map(wallUnder)).toEqual(["a wall", "the calls to the keyrings of the kernel are not refused behind it (add_key)"])
  })

  /** Each call, by the machine type that the kernel tells a filter, and its number. */
  const NUMBERS: Readonly<Record<string, readonly (readonly [string, number, number])[]>> = {
    x64: [["add_key", 248], ["request_key", 249], ["keyctl", 250]].flatMap(([name, number]) => [
      [`${name}`, 0xc000003e, Number(number)], [`${name} of x32`, 0xc000003e, 0x40000000 + Number(number)], [`${name} of the 32-bit x86`, 0x40000003, Number(number) + 38],
    ] as const),
    arm64: [["add_key", 0xc00000b7, 217], ["request_key", 0xc00000b7, 218], ["keyctl", 0xc00000b7, 219]],
  }
  it("each of the calls is tried", () => {
    for (const [machine, calls] of Object.entries(NUMBERS)) expect(FORBIDDEN[machine]!.map((each) => each.name).sort()).toEqual(calls.map(([name]) => name).sort())
  })
  it.each(NUMBERS[arch()] ?? [])("is none where the filter lets %s through, and only that", (name, machineType, number) => {
    const more = filterFile([[0x20, 0, 0, 4], [0x15, 0, 3, machineType], [0x20, 0, 0, 0], [0x15, 0, 1, number], ALLOW])
    const joined = join(folder(), "joined")
    writeFileSync(joined, Uint8Array.from([...readFileSync(more), ...readFileSync(ours())]))
    instead(withFilter(joined))
    const alone = join(folder(), "call")
    const { old, program } = FORBIDDEN[arch()]!.find((each) => each.name === name)!
    writeFileSync(alone, program, { mode: 0o755 })
    // A kernel without the calls of the 32-bit x86 has nothing that a filter could let through.
    if (old && runCommand("/bin/sh", ["-c", `'${alone}'; exit $?`]).code === 139) expect(openWall({ reads: [], run })).toHaveProperty("start")
    else expect(refusal()).toBe(`the calls to the keyrings of the kernel are not refused behind it (${name})`)
  })

  /** What the trial says when the answer of a call is changed: `null` leaves it out. */
  const answered = (call: number, code: number | null): string => {
    const wall = openWall({ reads: [], run: (each) => {
      const { exit, output } = run(each)
      const line = new RegExp(`^call ${call} 42\\n`, "m")
      expect(output).toMatch(line)
      return { exit, output: output.replace(line, code === null ? "" : `call ${call} ${code}\n`) }
    } })
    if (!("start" in wall)) return wall.reason
    wall.close()
    return "a wall"
  }
  it("only \"not permitted\" counts: a program that did not start, was stopped or said nothing is no answer", () => {
    const untried = (code: number | string): string => `it could not be tried whether the calls to the keyrings of the kernel are refused behind it (add_key: exit code ${code})`
    expect([42, 43, 0, 1, 126, 127, 139, 159, null].map((code) => answered(0, code))).toEqual([
      "a wall", "the calls to the keyrings of the kernel are not refused behind it (add_key)", ...[0, 1, 126, 127, 139, 159, "unknown"].map(untried),
    ])
  })
  it.skipIf(arch() !== "x64")("a kernel without the calls of the 32-bit x86 stops the program that makes one, and that is as good", () => {
    const old = FORBIDDEN["x64"]!.findIndex((each) => each.old)
    const { name, program } = FORBIDDEN["x64"]![old]!
    /** The trial with an instruction that stops the program (`hlt`) in the place of the two bytes at `at` in the program of this call. */
    const stoppedAt = (at: number): string => {
      const wall = openWall({ reads: [], run: (each) => {
        writeFileSync(join(dirname(each.args.find((arg) => arg.endsWith("/filter"))!), `call-${old}`), Uint8Array.from([...program.slice(0, at), 0xf4, 0x90, ...program.slice(at + 2)]))
        const { exit, output } = run(each)
        expect(output).toContain(`\ncall ${old} 139\n`)
        return { exit, output }
      } })
      if (!("start" in wall)) return wall.reason
      wall.close()
      return "a wall"
    }
    const call = program.findIndex((byte, i) => byte === 0xcd && program[i + 1] === 0x80)
    expect(call).toBeGreaterThan(120)
    // One that is stopped before it speaks, at its first instruction or at the write, was stopped for another reason than its call.
    const other = `it could not be tried whether the calls to the keyrings of the kernel are refused behind it (${name}: exit code 139)`
    expect([call, 120, 120 + 5 + 5 + 7 + 5].map(stoppedAt)).toEqual(["a wall", other, other])
    expect(answered(old, 126)).toContain("exit code 126")
  })

  /** Runs what is asked where no program of `dir` may be started. */
  const noexec = (dir: string) => (each: Walled): ReturnType<typeof run> =>
    run({ path: "/usr/bin/unshare", args: ["-rm", "/bin/sh", "-c", 'mount --bind "$1" "$1" && mount -o remount,bind,noexec "$1" || exit 9; shift; exec "$@"', "noexec", dir, each.path, ...each.args], env: each.env })
  const still = folder()
  const canMount = exists("/usr/bin/unshare") && noexec(still)({ path: "/bin/true", args: [], env: { PATH: "/usr/bin:/bin" } }).exit === 0
  it.skipIf(!canMount)("is one where programs of the folder for temporary files may not be started", () => {
    const dir = folder()
    put(dir, { it: "#!/bin/sh\n" })
    chmodSync(join(dir, "it"), 0o755)
    expect(noexec(dir)({ path: "/bin/sh", args: ["-c", `'${dir}/it'; echo $?`], env: { PATH: "/usr/bin:/bin" } }).output).toMatch(/^126\n/)
    vi.stubEnv("TMPDIR", dir)
    const wall = openWall({ reads: [], run: noexec(dir) })
    expect(wall).toHaveProperty("start")
    ;(wall as Wall).close()
  })

  it("is none on a machine whose calls the filter does not know", () => {
    const real = Object.getOwnPropertyDescriptor(process, "arch")!
    Object.defineProperty(process, "arch", { ...real, value: "riscv64" })
    try {
      expect(openWall({ reads: [], run: () => expect.unreachable() })).toEqual({ reason: "its filter of calls knows x86-64 and AArch64, and this is riscv64" })
    } finally {
      Object.defineProperty(process, "arch", real)
    }
  })

  // The machine code of both machines, as a disassembler reads it; only that of this machine is run here.
  it("the program for AArch64 is the one that was read with a disassembler", () => {
    const code = (i: number): readonly string[] => [...FORBIDDEN["arm64"]![i]!.program.slice(120)].map((byte) => byte.toString(16).padStart(2, "0")).join("").match(/.{8}/g)!
    const rest = ["010000d4", "1f040031", "e0079f1a", "00a80011", "a80b80d2", "010000d4"]
    expect([0, 1, 2].map(code)).toEqual(["281b80d2", "481b80d2", "681b80d2"].map((number) => ["000080d2", "010080d2", "020080d2", "030080d2", "040080d2", number, ...rest]))
  })

  it("is none where it shows the home of the user", () => {
    const home = folder()
    put(home, { ".secret": "" })
    vi.stubEnv("HOME", home)
    instead(edited(`s|^--remount-ro$|--ro-bind\\n${home}\\n${home}\\n--remount-ro|`))
    expect(refusal([folder()])).toBe(`${home} was seen behind it`)
  })

  it.each([["the root", "s|^--unshare-all$|&\\n--bind\\nFROM\\n/|", "/"], ["the temporary folder", "s|^--tmpfs$|--bind\\nFROM|", "/tmp"]])("is none where %s is a folder from outside, whatever lies in it", (_, change, at) => {
    instead(edited(change.replace("FROM", folder())))
    expect(refusal([folder()])).toBe(`${at} was seen behind it`)
  })

  it("the programs of the trial have no name that is known before, and none is left in a `/tmp` that is not the wall's", () => {
    const outside = folder()
    instead(edited(`s|^--tmpfs$|--bind\\n${outside}|`))
    const words: string[] = []
    const { reason } = openWall({ reads: [], run: (each) => {
      words.push(...each.args)
      return run({ ...each })
    } }) as NoWall
    // Where the folder of the wall lies in `/tmp`, `bwrap` makes empty folders there to show it.
    expect([reason, runCommand("find", [outside, "!", "-type", "d"]).stdout]).toEqual(["/tmp was seen behind it", ""])
    // Each place under `/tmp` that the script of the trial names.
    expect(words.find((word) => word.startsWith("name=$1"))!.match(/\/tmp\/[^ ;"]+/g)).toEqual(["/tmp/$name", "/tmp/$name", "/tmp/$name"])
  })

  it("is none where the trial cannot say what is mounted", () => {
    const silent = (each: Walled): ReturnType<typeof run> => {
      const { exit, output } = run(each)
      return { exit, stdout: "", output: output.split("\n").filter((line) => !line.startsWith("mount ")).join("\n") }
    }
    expect(openWall({ reads: [folder()], run: silent })).toEqual({ reason: "it cannot be told what is mounted behind it" })
  })

  it("the trial names no folder but those of the wall: what lies beside them is no input of a test that starts one", () => {
    const reads = folder()
    const words: string[] = []
    const wall = openWall({ reads: [reads], run: (each) => {
      words.push(...each.args)
      return run(each)
    } })
    if ("start" in wall) wall.close()
    expect(words).toContain(reads)
    expect(words.filter((word) => word === dirname(reads) || word === homedir())).toEqual([])
  })

  it("leaves nothing in the folder for temporary files, whether it held or not", () => {
    const own = folder()
    const bad = folder()
    put(bad, { bwrap: "#!/bin/sh\nexit 1\n" })
    chmodSync(join(bad, "bwrap"), 0o755)
    vi.stubEnv("TMPDIR", own)
    open().close()
    vi.stubEnv("PATH", `${bad}:${ENV.PATH}`)
    refusal()
    expect(readdirSync(own)).toEqual([])
  })
})

describe("what is said when the system refuses it", () => {
  const said = "bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted"
  it("names AppArmor's restriction only when the setting is on and bwrap failed so, and does not advise to switch it off", () => {
    const hint = likelyCause(said, "1\n")
    expect(hint).toMatch(/likely cause: AppArmor restricts user namespaces .* https:\/\/documentation\.ubuntu\.com\/release-notes\/24\.04\/ and docs\/getting-started\.md$/)
    expect(hint).not.toMatch(/sysctl|switch|disable|=\s*0/)
    for (const setting of ["0\n", "", "2"]) expect(likelyCause(said, setting)).toBe("")
    for (const other of ["", "bwrap: Can't mkdir /x: Operation not permitted", "bwrap: execvp x: No such file or directory", `echo ${said}`]) expect(likelyCause(other, "1\n")).toBe("")
  })
})
