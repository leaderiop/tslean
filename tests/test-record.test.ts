import { spawn } from "node:child_process"
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statfsSync, statSync, symlinkSync, writeFileSync, utimesSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { present } from "./support/present.ts"
import {
  buildTracer, changedDuring, changedParts, committed, completeList, differences, dropRecord, FIRST_RED, judge, keyMaker, leanSources, keepRedOutput, limitOf, lookUp, MAX_AGE_MS, MAX_RED_OUTPUTS, MEASURE, measure, pruneRecords, pruneRuns, redOutputsOf, readCheckLog, readLog, readRecord, readRecords, recordDirectory, runAlone, runEnvironment, settingsText,
  sharedPart, SKIPPED, staticImports, testFiles, whyNoRecord, worktree, writeRecord,
} from "../scripts/lib/test-record.mjs"
import { wronglyLeftOut } from "./support/settings-left-out.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"
import { readLeft } from "../scripts/lib/leftovers.mjs"

/**
 * What each test file reads (T-P6-374): the tracer on real programs, the rules from its log to a key, and whole
 * measurements in a small repository of its own. The danger is an input the key misses, so most rows here change one thing
 * a run looked at and expect another key.
 */

const REPO = process.cwd()
const CLI = path.join(REPO, "scripts/test-record.mjs")
/** Is the program there, and does it end well? The shell says 127 for one that is not there. */
const works = (...command: string[]): boolean => runCommand("sh", ["-c", '"$@"', "sh", ...command]).code === 0
const linux = process.platform === "linux" && process.arch === "x64" && works("cc", "--version")
// A program has one tracer. So this file cannot run alone in a check: it is red there at once, and vitest runs it.
if (linux && !/^TracerPid:\t0$/m.test(readFileSync("/proc/self/status", "utf8"))) throw new Error("this file starts the tracer, and is traced itself")
/**
 * GNU's program of this name. Ubuntu 26.04 has it under another one: its `mkdir` and `rm` can be those of uutils, which look at more
 * (`mkdir` first asks whether the folder is there, `rm` opens the folder around a file). That is an input, and not what a row is about
 * that says which looks are left.
 */
const gnu = (name: string): string => (existsSync(`/usr/bin/gnu${name}`) ? `gnu${name}` : name)
const overlays = linux && works("bwrap", "--dev-bind", "/", "/", "true")
/**
 * May a program make mounts of its own without `bwrap`, and may one that `bwrap` has started? AppArmor forbids both on Ubuntu, GitHub's machine (T-P6-829).
 * The rows that need it cannot hold there and are left out by these two names; one row says that this is the reason.
 */
const ownMounts = overlays && works("unshare", "-rm", "true")
const nestedMounts = overlays && works("bwrap", "--dev-bind", "/", "/", "bwrap", "--dev-bind", "/", "/", "true")

let tools: string
let tracer: string
let dir: string
let root: string

const put = (file: string, text: string, mode = 0o644) => {
  const place = path.join(root, file)
  mkdirSync(path.dirname(place), { recursive: true })
  writeFileSync(place, text)
  chmodSync(place, mode)
}
const git = (...args: string[]): string =>
  outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], { cwd: root }).trim()

beforeAll(() => {
  tools = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-test-record-tools-")))
  if (linux) tracer = buildTracer(tools)
})
afterAll(() => rmSync(tools, { recursive: true, force: true }))
beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-test-record-")))
  root = path.join(dir, "tree")
  mkdirSync(root)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** What a shell script looks at, by the tracer and the rules, in the small repository. */
function trace(script: string, options: { readonly env?: Record<string, string>; readonly limitMs?: number; readonly by?: string } = {}) {
  const log = path.join(dir, "log")
  const own = path.join(dir, "own")
  rmSync(own, { recursive: true, force: true })
  mkdirSync(own)
  const { code: status, ...said } = runCommand(options.by ?? tracer, ["-o", own, log, "/bin/sh", "-c", script], { cwd: root, env: { PATH: "/usr/bin:/bin", OWN: own, ...options.env }, limitMs: options.limitMs })
  return { status, ...said, log: readFileSync(log, "utf8"), ...readLog(readFileSync(log), { root, own: [own], gitFolders: [path.join(root, ".git")], tools: [] }) }
}

describe.runIf(linux)("the tracer sees what every process looks at", () => {
  beforeEach(() => {
    put("a/one.txt", "1\n")
    put("a/two.txt", "2\n")
    put("b/three.txt", "3\n")
  })

  it("a file opened by a program that a program starts, also by a relative path from another folder", () => {
    const { looks, none, stdout } = trace("(cd a; sh -c 'cat one.txt; cat ../b/three.txt')")
    expect(stdout).toBe("1\n3\n")
    expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "b/three.txt"]))
    expect(looks).not.toContain("a/two.txt")
    expect(none).toBeNull()
  })

  it("a build that waits for another one asks no user database for the names of the owners, which would take the key of its test (T-P6-737)", () => {
    const look = /ls -\w+ "\/proc\/\$pid\/fd"/.exec(readFileSync("packages/cli/src/lean/build-lock.ts", "utf8"))![0]
    const { stdout, none } = trace(`pid=$$; ${look}`)
    expect(stdout).toContain(" -> ")
    expect(none).toBeNull()
  })

  it("a file that is only asked about, one that is not there, and a program that is not there", () => {
    expect(trace("test -e a/two.txt; test -e a/nope.txt; cat b/none.txt; ./a/tool; true").looks).toEqual(expect.arrayContaining(["a/two.txt", "a/nope.txt", "b/none.txt", "a/tool"]))
  })

  it("the names in a folder, and not the files in it", () => {
    const { looks, lists } = trace("ls a")
    expect(lists).toContain("a")
    expect(looks).not.toContain("a/one.txt")
  })

  it("a link: the link itself, and the file it leads to", () => {
    symlinkSync("../b/three.txt", path.join(root, "a/link"))
    symlinkSync("../a", path.join(root, "b/folder"))
    expect(trace("cat a/link").looks).toEqual(expect.arrayContaining(["a/link", "b/three.txt"]))
    expect(trace("test -e a/link").looks).toEqual(expect.arrayContaining(["a/link", "b/three.txt"]))
    expect(trace("cat b/folder/two.txt").looks).toEqual(expect.arrayContaining(["b/folder", "a/two.txt"]))
    symlinkSync("b/folder", path.join(root, "chain"))
    expect(trace("test -e chain/none; ls chain/../a").looks, "each link at its own place").toEqual(expect.arrayContaining(["chain", "b/folder", "a/none"]))
  })

  it.each<readonly [string, string, readonly string[], readonly string[]]>([
    ["a file that is not there", "ln -s $PWD/a/none $OWN/l", ["l"], ["a/none"]],
    ["a file that is not there, by a way from the link", "ln -s ../tree/a/none $OWN/l", ["l"], ["a/none"]],
    ["another link, that leads to a file", "ln -s $PWD/a/link $OWN/l", ["l"], ["a/link", "b/three.txt"]],
    ["another link, that leads nowhere", "ln -s $PWD/a/broken $OWN/l", ["l"], ["a/broken", "b/none"]],
    ["a folder that is not there", "ln -s $PWD/none $OWN/l", ["l/x", "l/x/y"], ["none"]],
    ["a folder in a folder that is not there, which has to come first", "ln -s $PWD/none/deep $OWN/l; ln -s l $OWN/to", ["to/x"], ["none"]],
  ])("a link that the run made, to %s: all that is in the repository on that way is asked about (T-P6-864)", (_, make, names, expected) => {
    symlinkSync("../b/three.txt", path.join(root, "a/link"))
    symlinkSync("../b/none", path.join(root, "a/broken"))
    for (const ask of ["cat", "test -e", "ls -L"]) for (const name of names) {
      const { looks, seen } = trace(`${make}; ${ask} "$OWN/${name}"`)
      expect(looks, `${ask} ${name}`).toEqual(expect.arrayContaining([...expected]))
      // What was not there and is there at the end came during the run.
      for (const file of expected.filter((file) => file.includes("none"))) expect([...(seen.get(file) ?? [])], `${ask} ${name}`).toEqual([false])
    }
  })

  it("a link into `/proc/self` is not followed: there that is the recorder, whose open files the program never named (T-P6-864)", () => {
    for (const name of ["a/of-the-recorder", "a/removed-of-the-recorder"]) writeFileSync(path.join(root, name), "x\n")
    const log = path.join(dir, "log")
    // The shell gives the recorder a file as number 9 and a removed one as number 8, and the program closes both at once.
    runCommand("/bin/sh", ["-c", `exec 9< a/of-the-recorder 8< a/removed-of-the-recorder; rm a/removed-of-the-recorder; exec '${tracer}' '${log}' /bin/sh -c 'exec 9<&- 8<&-; ln -s /proc/self/fd/9 "$OWN/l"; for name in /dev/fd/9 /dev/fd/8 "$OWN/l"; do test -e $name; cat $name; done; true'`], { cwd: root, env: { PATH: "/usr/bin:/bin", OWN: dir } })
    expect(readFileSync(log, "utf8").split("\0")).toEqual(expect.arrayContaining([path.join(dir, "l"), "/dev/fd"]))
    expect(readLog(readFileSync(log), { root }).looks.filter((file) => file.includes("of-the-recorder"))).toEqual([])
  })

  it("what is asked about by a link to the current folder of the process takes the key, and the open file behind `/dev/stdin` does not (T-P6-864)", () => {
    expect(trace('ln -s /proc/self/cwd "$OWN/here"; cd a; test -e "$OWN/here/one.txt"').none).toContain("whose place here is not known")
    const { none, looks } = trace("cat /dev/stdin < a/one.txt; test -e /dev/stdin < a/two.txt; cat /dev/fd/8 8< b/three.txt")
    expect(none).toBeNull()
    expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "a/two.txt", "b/three.txt"]))
  })

  it("a link in a folder of the run, removed again, does not hide what is behind it", () => {
    const { looks, lists } = trace(`ln -s ${root}/a "$OWN/l"; test -e "$OWN/l/nope.txt"; cat "$OWN/l/one.txt"; ls "$OWN/l/"; rm "$OWN/l"`)
    expect(looks).toEqual(expect.arrayContaining(["a/nope.txt", "a/one.txt"]))
    expect(lists).toContain("a")
  })

  it("what the run wrote is no input, in its own folder or in the repository; what it added to is one", () => {
    const { looks, none } = trace('echo x > "$OWN/f"; cat "$OWN/f"; echo x > a/new.txt; cat a/new.txt; ' + `${gnu("mkdir")} c; echo y > c/f; cat c/f; ${gnu("rm")} -r c a/new.txt; ` + 'echo z >> a/one.txt; cat a/one.txt')
    expect(looks.filter((name: string) => !name.startsWith("/"))).toEqual(["a/one.txt"])
    expect(none).toBeNull()
  })

  it("a folder the run made is an input when it first asked whether it was there, as mkdir of uutils does", () => {
    const { looks, none } = trace("test -e c || mkdir c; echo y > c/f; cat c/f; rm -r c")
    expect(looks).toContain("c")
    expect(looks).not.toContain("c/f")
    expect(none).toBeNull()
  })

  it("a file that is overwritten counts when it was read before", () => {
    expect(trace("cat a/one.txt; echo n > a/one.txt").looks).toContain("a/one.txt")
    expect(trace("echo n > a/one.txt; cat a/one.txt").looks).not.toContain("a/one.txt")
  })

  it("a copy, a hard link and a move count what they took", () => {
    expect(trace('cp a/one.txt "$OWN/c"; cat "$OWN/c"').looks).toContain("a/one.txt")
    expect(trace('ln a/one.txt "$OWN/h"; cat "$OWN/h"').looks).toContain("a/one.txt")
    const moved = trace('mv a/one.txt b/moved.txt; cat b/moved.txt')
    expect(moved.looks).toContain("a/one.txt")
    expect(moved.none).toContain("removes a file it did not write")
  })

  it("no key: a file of the repository that is removed, a folder of it that is moved", () => {
    expect(trace("rm a/one.txt").none).toBe("removes a file it did not write")
    expect(trace("mv a c; ls c").none).toContain("moves a folder of the repository")
  })

  it("no key: a file outside the repository that is removed or moved away; what the run made there may go", () => {
    const outside = path.join(dir, "outside")
    const given = () => (rmSync(outside, { recursive: true, force: true }), mkdirSync(outside), writeFileSync(path.join(outside, "given"), "1\n"))
    const replaced = ['echo x > "$OUTSIDE/given"; rm "$OUTSIDE/given"', 'echo x > "$OUTSIDE/given"; mv "$OUTSIDE/given" "$OWN/x"', 'echo x > "$OWN/x"; mv "$OWN/x" "$OUTSIDE/given"; rm "$OUTSIDE/given"']
    for (const script of ['rm "$OUTSIDE/given"', 'mv "$OUTSIDE/given" "$OWN/x"', ...replaced]) {
      given()
      expect(trace(`cat "$OUTSIDE/given"; ${script}`, { env: { OUTSIDE: outside } }), script).toMatchObject({ status: 0, none: "removes a file it did not write" })
    }
    given()
    // It asks first whether its own file is there.
    expect(trace('test -e "$OUTSIDE/lock" || echo x > "$OUTSIDE/lock"; cat "$OUTSIDE/lock"; rm "$OUTSIDE/lock"', { env: { OUTSIDE: outside } })).toMatchObject({ status: 0, none: null })
    expect(trace('echo x > "$OUTSIDE/new"; mkdir "$OUTSIDE/d"; rm -r "$OUTSIDE/new" "$OUTSIDE/d"; cat "$OUTSIDE/given"', { env: { OUTSIDE: outside } })).toMatchObject({ status: 0, none: null })
    // The kept answers of Lean are named by a hash of their inputs; a run that keeps one more may drop an old one.
    expect(readLog(Buffer.from(["u", "0", "/tools/old", "", ""].join("\0")), { root, tools: ["/tools"] }).none).toBeNull()
  })

  // Each asks for something that is not there, so nothing stays in the kernel.
  it.each<readonly [string, string, string | null]>([
    ["shmget", "0x74736c, 0L, 0", "uses memory, a semaphore or a queue that other processes can find"],
    ["semget", "0x74736c, 0, 0", "uses memory, a semaphore or a queue that other processes can find"],
    ["msgget", "0x74736c, 0", "uses memory, a semaphore or a queue that other processes can find"],
    ["mq_open", '"tsl-none", O_RDONLY, 0, 0L', "uses memory, a semaphore or a queue that other processes can find"],
    // IPC_PRIVATE, of no size: refused.
    ["shmget", "0, 0L, 01600", null],
  ])("what processes share without a path, by the call %s with %s", (call, args, reason) => {
    expect(calling(`SYS_${call}, ${args}`).none).toBe(reason)
  })

  it("no key: git about this repository, but not about another one; the load of the machine; a connection", () => {
    git("init", "-q")
    expect(trace("git status").none).toBe("asks git about this repository")
    expect(trace('cd "$OWN" && git init -q . && git status').none).toBeNull()
    expect(trace("cat /proc/loadavg").none).toBe("reads how busy the machine is (/proc/loadavg)")
    expect(trace("cat /proc/pressure/memory").none).toContain("/proc/pressure/memory")
    expect(trace("cat /proc/meminfo").none).toBeNull()
    const connect = (to: string) => `${process.execPath} -e 'require("net").connect(${to}).on("error", () => {})'`
    expect(trace(connect('9, "127.0.0.1"')).none).toBe("connects (family:2)")
    expect(trace(`${process.execPath} -e 'require("dgram").createSocket("udp4").send("x", 9, "127.0.0.1", () => process.exit())'`).none).toBe("connects (family:2)")
    expect(trace("ls /proc").none).toContain("lists the processes of the machine")
    expect(trace(connect('"/run/nobody.sock"')).none).toBe("connects (unix:/run/nobody.sock)")
    writeFileSync(path.join(dir, "netlink.c"), "#include <linux/netlink.h>\n#include <sys/socket.h>\nint main(void) { struct sockaddr_nl a = {.nl_family = AF_NETLINK}; return connect(socket(AF_NETLINK, SOCK_RAW, 0), (struct sockaddr *)&a, sizeof a); }\n")
    outputOf("cc", ["-o", path.join(dir, "netlink"), path.join(dir, "netlink.c")])
    expect(trace(path.join(dir, "netlink")), "asks this kernel").toMatchObject({ none: null, status: 0 })
    // The longest name the kernel takes, whole: a cut one could be that of a folder of the run.
    const longest = `/run/${"n".repeat(102)}`
    expect(trace(connect(`"${longest}"`)).none).toBe(`connects (unix:${longest})`)
    // Short, for a long temporary folder.
    expect(trace(connect('process.env.OWN + "/s"')).none).toBeNull()
  })

  it("a program that is searched where it is not: nothing was there", () => {
    mkdirSync(path.join(root, "no-programs"), { recursive: true })
    const { seen, status } = trace(`${process.execPath} -e 'require("child_process").execFileSync("true", { env: { PATH: process.cwd() + "/no-programs:/usr/bin" } })'`)
    expect(status).toBe(0)
    expect([...(seen.get("no-programs/true") ?? [])]).toEqual([false])
  })

  it("the code of the program is passed on, and a signal as 128 and its number", () => {
    expect(trace("exit 7").status).toBe(7)
    expect(trace("kill -TERM $$").status).toBe(143)
  })

  it("threads, stopped and continued children, and programs that replace a thread are followed to their end", () => {
    put("many.mjs", 'import fs from "node:fs"; import { Worker } from "node:worker_threads"\nif (process.argv[2]) await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((done) => new Worker(`require("fs").readFileSync("t/${i}"); require("fs").promises.readFile("p/${i}")`, { eval: true }).on("exit", done))))\n')
    for (let i = 0; i < 8; i += 1) for (const folder of ["t", "p"]) put(`${folder}/${i}`, "x")
    const { looks, stdout } = trace(`${process.execPath} many.mjs go; sh -c 'kill -STOP $$; echo on; cat a/two.txt' & sleep 0.5; echo waited; kill -CONT $!; wait`)
    expect(stdout, "a stopped process stays stopped").toBe("waited\non\n2\n")
    expect(looks).toEqual(expect.arrayContaining([...Array.from({ length: 8 }, (_, i) => [`t/${i}`, `p/${i}`]).flat(), "a/two.txt"]))
  })

  it("each look is written once, however many there are", () => {
    writeFileSync(path.join(dir, "loop.mjs"), 'import fs from "node:fs"\nfor (let round = 0; round < 3; round += 1) for (let i = 0; i < 20000; i += 1) fs.existsSync(`many/${i}`)\n')
    const { looks } = trace(`${process.execPath} ${path.join(dir, "loop.mjs")}`)
    expect(looks.filter((name: string) => name.startsWith("many/"))).toHaveLength(20000)
    expect(readFileSync(path.join(dir, "log"), "utf8").split("\0").filter((field) => field.endsWith("/many/7"))).toHaveLength(1)
  })

  it.each(["fork", "vfork"])("a child made with %s is followed", (make) => {
    writeFileSync(path.join(dir, "child.c"), `#include <sys/wait.h>\n#include <unistd.h>\nint main(void) { if (${make}() == 0) { execl("/bin/cat", "cat", "a/two.txt", (char *)0); _exit(1); } int s; wait(&s); return s != 0; }\n`)
    outputOf("cc", ["-o", path.join(dir, "child"), path.join(dir, "child.c")])
    const { looks, status } = trace(path.join(dir, "child"))
    expect(status).toBe(0)
    expect(looks).toContain("a/two.txt")
  })

  /** A program that makes one call by its number, with `D` the open folder `a`, `b` a place for the answer. */
  const calling = (call: string) => {
    writeFileSync(path.join(dir, "call.c"), `#define _GNU_SOURCE\n#include <fcntl.h>\n#include <linux/openat2.h>\n#include <linux/stat.h>\n#include <string.h>\n#include <sys/syscall.h>\n#include <unistd.h>\nstatic char b[65536];\nint main(void) { int D = open("a", O_PATH | O_DIRECTORY); (void)D; char *none[] = {0}; (void)none; struct open_how how = {0}; (void)how; return syscall(${call}) < 0; }\n`)
    outputOf("cc", ["-o", path.join(dir, "call"), path.join(dir, "call.c")])
    return trace(path.join(dir, "call"))
  }

  // A shell or a test asks about most files in two ways, so a call that is missing in the table of the tracer shows only alone.
  it.each<readonly [string, string, string]>([
    ["open", '"a/one.txt", O_RDONLY', "a/one.txt"],
    ["openat", 'D, "one.txt", O_RDONLY', "a/one.txt"],
    ["openat2", 'D, "one.txt", &how, sizeof how', "a/one.txt"],
    ["creat", '"a/none/x", 0644', "a/none/x"],
    ["stat", '"a/one.txt", b', "a/one.txt"],
    ["lstat", '"a/one.txt", b', "a/one.txt"],
    ["newfstatat", 'D, "one.txt", b, 0', "a/one.txt"],
    ["statx", 'D, "one.txt", 0, STATX_ALL, b', "a/one.txt"],
    ["access", '"a/one.txt", 0', "a/one.txt"],
    ["faccessat", 'D, "one.txt", 0', "a/one.txt"],
    ["faccessat2", 'D, "one.txt", 0, 0', "a/one.txt"],
    ["readlink", '"a/one.txt", b, 9', "a/one.txt"],
    ["readlinkat", 'D, "one.txt", b, 9', "a/one.txt"],
    ["getxattr", '"a/one.txt", "user.x", b, 9', "a/one.txt"],
    ["lgetxattr", '"a/one.txt", "user.x", b, 9', "a/one.txt"],
    ["listxattr", '"a/one.txt", b, 9', "a/one.txt"],
    ["llistxattr", '"a/one.txt", b, 9', "a/one.txt"],
    ["chdir", '"a/one.txt"', "a/one.txt"],
    ["execve", '"a/one.txt", none, none', "a/one.txt"],
    ["execveat", 'D, "one.txt", none, none, 0', "a/one.txt"],
    ["mkdir", '"a/one.txt", 0755', "a/one.txt"],
    ["mkdirat", 'D, "one.txt", 0755', "a/one.txt"],
    ["rename", '"a/one.txt", "a/new"', "a/one.txt"],
    ["renameat", 'D, "one.txt", D, "new"', "a/one.txt"],
    ["renameat2", 'D, "one.txt", D, "new", 0', "a/one.txt"],
    ["link", '"a/one.txt", "a/new"', "a/one.txt"],
    ["linkat", 'D, "one.txt", D, "new", 0', "a/one.txt"],
    ["symlink", '"x", "a/one.txt"', "a/one.txt"],
    ["symlinkat", '"x", D, "one.txt"', "a/one.txt"],
    ["unlink", '"a/one.txt"', "a/one.txt"],
    ["unlinkat", 'D, "one.txt", 0', "a/one.txt"],
    ["rmdir", '"a/one.txt"', "a/one.txt"],
    ["chmod", '"a/one.txt", 0644', "a/one.txt"],
    ["fchmodat", 'D, "one.txt", 0644', "a/one.txt"],
    ["fchmodat2", 'D, "one.txt", 0644, 0', "a/one.txt"],
    ["chown", '"a/one.txt", -1, -1', "a/one.txt"],
    ["lchown", '"a/one.txt", -1, -1', "a/one.txt"],
    ["fchownat", 'D, "one.txt", -1, -1, 0', "a/one.txt"],
    ["utime", '"a/one.txt", 0', "a/one.txt"],
    ["utimes", '"a/one.txt", 0', "a/one.txt"],
    ["futimesat", 'D, "one.txt", 0', "a/one.txt"],
    ["utimensat", 'D, "one.txt", 0, 0', "a/one.txt"],
    ["truncate", '"a/one.txt", 1L', "a/one.txt"],
    ["setxattr", '"a/one.txt", "user.x", "v", 1L, 0', "a/one.txt"],
    ["lsetxattr", '"a/one.txt", "user.x", "v", 1L, 0', "a/one.txt"],
    ["removexattr", '"a/one.txt", "user.x"', "a/one.txt"],
    ["lremovexattr", '"a/one.txt", "user.x"', "a/one.txt"],
    ["setxattrat", 'D, "one.txt", 0, "user.x", b, 16L', "a/one.txt"],
    ["getxattrat", 'D, "one.txt", 0, "user.x", b, 16L', "a/one.txt"],
    ["listxattrat", 'D, "one.txt", 0, b, 9L', "a/one.txt"],
    ["removexattrat", 'D, "one.txt", 0, "user.x"', "a/one.txt"],
    ["file_getattr", 'D, "one.txt", b, 24L, 0', "a/one.txt"],
    ["file_setattr", 'D, "one.txt", b, 24L, 0', "a/one.txt"],
    ["name_to_handle_at", 'D, "one.txt", b, b + 512, 0', "a/one.txt"],
    ["mknod", '"a/one.txt", 0100644, 0', "a/one.txt"],
    ["mknodat", 'D, "one.txt", 0100644, 0', "a/one.txt"],
    ["inotify_add_watch", 'syscall(SYS_inotify_init1, 0), "a/one.txt", 2', "a/one.txt"],
    ["fanotify_mark", '-1, 1, 2L, D, "one.txt"', "a/one.txt"],
  ])("the call %s, made by its number and alone", (call, args, looked) => {
    expect(calling(`SYS_${call}, ${args}`).looks).toContain(looked)
  })

  it.each(["getdents", "getdents64"])("the names in a folder by %s", (call) => {
    expect(calling(`SYS_${call}, open("a", O_RDONLY | O_DIRECTORY), b, sizeof b`)).toMatchObject({ status: 0, lists: expect.arrayContaining(["a"]) })
  })

  it("a folder that is watched counts as listed: a new name in it is seen", () => {
    expect(calling('SYS_inotify_add_watch, syscall(SYS_inotify_init1, 0), "a", 256')).toMatchObject({ status: 0, lists: expect.arrayContaining(["a"]) })
  })

  it("a file that is watched behind a link counts at its own place", () => {
    symlinkSync("../a", path.join(root, "b/folder"))
    expect(calling('SYS_inotify_add_watch, syscall(SYS_inotify_init1, 0), "b/folder/one.txt", 2').lists).toContain("a/one.txt")
  })

  it.each<readonly [string, string, string]>([
    ["statfs", '"a/one.txt", b', "asks how full a disk is"],
    ["fstatfs", 'open("a/one.txt", O_RDONLY), b', "asks how full a disk is"],
    ["mount", '"none", "a", "tmpfs", 0L, 0L', "changes its view of the files"],
    ["umount2", '"a", 0', "changes its view of the files"],
    ["move_mount", 'D, "one.txt", D, "two.txt", 0', "changes its view of the files"],
    ["open_tree", 'D, "one.txt", 0', "changes its view of the files"],
    ["chroot", '"a"', "changes its view of the files"],
    ["pivot_root", '"a", "a"', "changes its view of the files"],
    ["setns", 'open("/proc/self/ns/mnt", O_RDONLY), 0', "changes its view of the files"],
    ["fsmount", "-1, 0, 0", "changes its view of the files"],
    ["open_tree_attr", 'D, "one.txt", 0, 0, 0', "changes its view of the files"],
  ])("no key after the call %s", (call, args, reason) => {
    expect(calling(`SYS_${call}, ${args}`).none).toContain(reason)
  })

  describe.runIf(overlays)("a program that joins what another program has (T-P6-855)", () => {
    /** A program starts another one with users, processes, mounts and a host name of its own, does `joins` in C, and then `then` in a child. `user`, `pid`, `mnt`: those of the other one. */
    const joining = (joins: string, then = "show(\"a/one.txt\")") => {
      writeFileSync(path.join(dir, "join.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <linux/capability.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <sys/mount.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <unistd.h>
static int of(int pid, const char *kind) {
  char name[64];
  snprintf(name, sizeof name, "/proc/%d/ns/%s", pid, kind);
  return open(name, O_RDONLY);
}
static int show(const char *name) {
  char text[16];
  int file = open(name, O_RDONLY), size = read(file, text, sizeof text);
  return size > 0 && write(1, text, size) == size ? 0 : 9;
}
/* Takes every right that it has in its own users from the program, as AppArmor does on Ubuntu with one that made them. */
static int drop(void) {
  struct __user_cap_header_struct head = {_LINUX_CAPABILITY_VERSION_3, 0};
  struct __user_cap_data_struct none[2] = {{0}};
  return syscall(SYS_capset, &head, none);
}
int main(void) {
  int ready[2], status;
  char one;
  if (pipe(ready) != 0) return 1;
  int other = fork();
  if (other == 0) {
    if (unshare(CLONE_NEWUSER | CLONE_NEWPID | CLONE_NEWNS | CLONE_NEWUTS) != 0) _exit(1);
    /* The first process of the new space: without one nobody can be started in it. */
    if (fork() == 0) { write(ready[1], "1", 1); pause(); }
    pause();
  }
  if (read(ready[0], &one, 1) != 1) return 2;
  char of_child[64];
  int first = 0;
  snprintf(of_child, sizeof of_child, "/proc/%d/task/%d/children", other, other);
  FILE *children = fopen(of_child, "r");
  if (children == NULL || fscanf(children, "%d", &first) != 1) return 3;
  fclose(children);
  int user = of(first, "user"), pid = of(first, "pid"), mnt = of(first, "mnt"), handle = syscall(SYS_pidfd_open, first, 0);
  if (user < 0 || pid < 0 || mnt < 0 || handle < 0) return 4;
  int joined = (${joins}) ? 0 : 5;
  if (joined == 0 && fork() == 0) _exit(${then});
  if (joined == 0) wait(&status);
  kill(first, SIGKILL);
  kill(other, SIGKILL);
  return joined != 0 ? joined : WEXITSTATUS(status);
}
`)
      outputOf("cc", ["-w", "-o", path.join(dir, "join"), path.join(dir, "join.c")])
      return trace(path.join(dir, "join"))
    }
    const USER = "setns(user, CLONE_NEWUSER) == 0"
    const VIEW = "changes its view of the files"

    it.each([
      ["the users", USER],
      ["the users, and then the processes", `${USER} && setns(pid, CLONE_NEWPID) == 0`],
      ["both at once, by a handle of the process", "setns(handle, CLONE_NEWUSER | CLONE_NEWPID) == 0"],
    ])("%s: the key stays, and what its child reads is in the record", (_, joins) => {
      const { status, stdout, none, looks } = joining(joins)
      expect({ status, stdout, none }).toEqual({ status: 0, stdout: "1\n", none: null })
      expect(looks).toContain("a/one.txt")
    })

    it.each([
      ["the mounts", `${USER} && setns(mnt, CLONE_NEWNS) == 0`],
      ["the mounts, and does not say so", `${USER} && setns(mnt, 0) == 0`],
      ["the users, and does not say so", "setns(user, 0) == 0"],
      ["several kinds and the mounts among them, by a handle of the process", "setns(handle, CLONE_NEWUSER | CLONE_NEWPID | CLONE_NEWNS) == 0"],
      ["the users and a kind that nobody here has judged, the host name", "setns(handle, CLONE_NEWUSER | CLONE_NEWUTS) == 0"],
    ])("%s: no key", (_, joins) => {
      const { status, none } = joining(joins, "0")
      expect({ status, none }).toEqual({ status: 0, none: expect.stringContaining(VIEW) })
    })

    it("the users, and then it mounts: that call takes the key", () => {
      // The mounts belong to other users, so the kernel refuses it. The call counts all the same.
      expect(joining(USER, 'mount("b", "a", 0, MS_BIND, 0) == -1 ? 0 : 1')).toMatchObject({ status: 0, none: expect.stringContaining(VIEW) })
    })

    /** Takes mounts of its own, puts the folder `b` at the path `a`, and reads a file there. 1: the kernel refuses the mounts. */
    const OWN_MOUNTS = 'unshare(CLONE_NEWNS) != 0 || mount("b", "a", 0, MS_BIND, 0) != 0 ? 1 : show("a/three.txt")'
    const NEW_USERS = "unshare(CLONE_NEWUSER) == 0"
    const said = ({ status, stdout, none, looks }: ReturnType<typeof joining>) => ({ status, stdout, none, behind: looks.some((file: string) => file === "b/three.txt") })
    const MOUNTED = { status: 0, stdout: "3\n", none: null, behind: true }
    const REFUSED = { status: 1, stdout: "", none: null, behind: false }

    it("the users, and then it has mounts of its own: what it reads behind them is in the record", () => {
      expect(said(joining(USER, OWN_MOUNTS))).toEqual(MOUNTED)
    })

    // Ubuntu's AppArmor takes the rights from a program that made users, and not from one that joined them. So the same program may mount after the one and not after the other.
    it("users that it made itself, and then mounts of its own: the same record where the machine allows them, and else that of a program without the right", () => {
      expect(said(joining(`${NEW_USERS} && drop() == 0`, OWN_MOUNTS)), "without the right, on every machine").toEqual(REFUSED)
      expect(said(joining(NEW_USERS, OWN_MOUNTS)), `may it here: ${ownMounts}`).toEqual(ownMounts ? MOUNTED : REFUSED)
    })

    it("a mount that the kernel refuses to a program with mounts of its own changes no path in the record", () => {
      const late = joining(USER, 'unshare(CLONE_NEWNS) != 0 || drop() != 0 ? 7 : mount("b", "a", 0, MS_BIND, 0) == 0 ? 8 : show("a/one.txt")')
      expect(said(late)).toEqual({ status: 0, stdout: "1\n", none: null, behind: false })
      expect(late.looks).toContain("a/one.txt")
    })
  })

  it("how full a file system of the kernel is says nothing: every program that knows SELinux asks", () => {
    expect(calling('SYS_statfs, "/sys", b').none).toBeNull()
  })

  it("the two places where libselinux looks for its file system are no question about a disk, and no other place is one of them", () => {
    for (const place of ["/sys/fs/selinux", "/selinux"]) expect(calling(`SYS_statfs, "${place}", b`).none, place).toBeNull()
    expect(calling('SYS_statfs, "/selinux", b').looks, "whether it is there is an input").toContain("/selinux")
    for (const place of ["/selinux/none", "/selinux2", "/", "a/selinux"]) expect(calling(`SYS_statfs, "${place}", b`).none, place).toBe("asks how full a disk is")
  })

  describe("on a tmpfs, where a folder has more than one link", () => {
    let memory: string
    beforeEach(() => {
      memory = realpathSync(mkdtempSync("/dev/shm/tsl-test-record-"))
      expect(statfsSync(memory).type, "/dev/shm is a tmpfs").toBe(0x01021994)
    })
    afterEach(() => rmSync(memory, { recursive: true, force: true }))
    const made = (script: string) => trace(`${gnu("mkdir")} -p "$MEMORY/t/c"; echo x > "$MEMORY/t/c/f"; ${script}`, { env: { MEMORY: memory } })

    // Each program of this machine: what `rm` is, and GNU's where that is another one.
    const walks = [["rm", "-r"], ["chown", '-R "$(id -u)"'], ["chgrp", '-R "$(id -g)"']].flatMap(([name, how]) => [...new Set([name!, gnu(name!)])].map((program) => `${program} ${how} "$MEMORY/t"`))
    it.each(walks)("%s asks at most which kind of file system it is, and that is no input", (script) => {
      const { status, none, looks } = made(script)
      expect(status).toBe(0)
      // They look the number up as a name first, and the C library of Ubuntu asks nscd: a reason of its own, and not the one of this row.
      expect((none ?? "").split("; ").filter((reason: string) => reason !== "" && reason !== "connects (unix:/var/run/nscd/socket)")).toEqual([])
      expect(looks.filter((name: string) => name.startsWith(`${memory}/`))).toEqual([])
    })

    it("a program that asks how full it is has no key, also about a folder the run made", () => {
      expect(made('stat -f -c %a "$MEMORY/t"').none).toBe("asks how full a disk is")
      expect(made('df "$MEMORY/t"').none).toContain("asks how full a disk is")
      expect(calling(`SYS_fstatfs, open(${JSON.stringify(memory)}, O_RDONLY), b`).none).toBe("asks how full a disk is")
    })

    it("a file there is an input like all others", () => {
      writeFileSync(path.join(memory, "given"), "1\n")
      expect(trace('cat "$MEMORY/given"; test -e "$MEMORY/none"', { env: { MEMORY: memory } }).looks).toEqual(expect.arrayContaining([`${memory}/given`, `${memory}/none`]))
    })

    it("a program that is only called rm is not known: it could read the free space", () => {
      copyFileSync(`/usr/bin/${gnu("rm")}`, path.join(dir, "rm"))
      chmodSync(path.join(dir, "rm"), 0o755)
      expect(made(`${path.join(dir, "rm")} -r "$MEMORY/t"`)).toMatchObject({ status: 0, none: "asks how full a disk is" })
    })
  })

  it("nothing is written down of the folder that was made for the run, but what a link there leads to, what came over its edge, a question about its disk and a connection (T-P6-855)", () => {
    const about = (log: string): string[] => {
      const fields = log.split("\0")
      const rows = Array.from({ length: Math.floor(fields.length / 4) }, (_, i) => fields.slice(4 * i, 4 * i + 4))
      return rows.filter((row) => row.some((field) => field.includes(path.join(dir, "own")))).map((row) => row.join(" ").replaceAll(dir, ""))
    }
    const quiet = trace('echo x > "$OWN/f"; cat "$OWN/f"; mkdir "$OWN/d"; mv "$OWN/f" "$OWN/d/g"; ln -s d "$OWN/e"; cat "$OWN/e/g"; test -e "$OWN/none"; ls "$OWN/d"; rm -r "$OWN/d"')
    expect(quiet.stdout).toBe("x\nx\ng\n")
    expect(about(quiet.log)).toEqual([])
    // A folder whose name only begins like it is another one.
    mkdirSync(path.join(dir, "own2"))
    expect(about(trace('echo x > "${OWN}2/f"; cat "${OWN}2/f"').log)).toContain("w 0 /own2/f ")
    const edge = trace(`ln -s ${root}/a/one.txt "$OWN/l"; cat "$OWN/l"; ln a/two.txt "$OWN/h"; stat -f "$OWN"`)
    expect(about(edge.log)).toEqual(expect.arrayContaining(["r 0 /own/l /tree/a/one.txt", "m 0 /own/h /tree/a/two.txt", "f 0 /own "]))
    expect(edge.looks).toEqual(expect.arrayContaining(["a/one.txt", "a/two.txt"]))
    expect(edge.none).toBe("asks how full a disk is")
  })

  /** One thread looks at the empty file `own/<i>/x` until it sees something, and another one changes what is there, once: then it was `given/<i>/x`. */
  const race = (times: number, change: string, before = "", opens = "open(name, O_RDONLY)") => {
    writeFileSync(path.join(dir, "swap.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
static atomic_int turn = -1, done = -1;
static int dir = -1;
#define SEEN 1000000
static int looks(int at, const char *path) { struct stat found; return fstatat(at, path, &found, 0) == 0 && found.st_size == 1 ? SEEN : -1; }
static char *base;
#define NAMES \\
  char folder[512], name[512], link[512], to[512], given[512], given_folder[512]; \\
  snprintf(folder, 512, "%s/own/%d", base, i), snprintf(name, 512, "%s/x", folder), snprintf(link, 512, "%s/link", folder), snprintf(to, 512, "%s/own/to%d", base, i); \\
  snprintf(given_folder, 512, "%s/given/%d", base, i), snprintf(given, 512, "%s/x", given_folder);
static void *changes(void *none) {
  for (int i = 0; i < ${times}; i++) {
    NAMES
    while (atomic_load(&turn) < i) continue;
    ${change}
    atomic_store(&done, i);
  }
  return none;
}
int main(int count, char **words) {
  pthread_t other;
  char text[8];
  base = words[1];
  for (int i = 0; i < ${times}; i++) {
    NAMES
    mkdir(folder, 0700);
    close(open(name, O_CREAT | O_WRONLY, 0600));
    if (symlink(given, link) != 0 || symlink(given_folder, to) != 0) return 1;
  }
  pthread_create(&other, NULL, changes, NULL);
  for (int i = 0; i < ${times}; i++) {
    NAMES
    ${before}
    atomic_store(&turn, i);
    for (int through = 0; !through;) {
      int file = ${opens};
      through = file == SEEN || read(file, text, 1) == 1;
      if (file >= 0 && file != SEEN) close(file);
    }
    while (atomic_load(&done) < i) continue;
    if (dir >= 0) close(dir);
  }
  pthread_join(other, NULL);
  puts("all");
}
`)
    outputOf("cc", ["-O1", "-w", "-pthread", "-o", path.join(dir, "swap"), path.join(dir, "swap.c")])
    for (let i = 0; i < times; i++) {
      mkdirSync(path.join(dir, `given/${i}`), { recursive: true })
      writeFileSync(path.join(dir, `given/${i}/x`), "x")
    }
    const { status, stdout, looks, none } = trace(`${path.join(dir, "swap")} ${dir}`)
    expect({ status, stdout }).toEqual({ status: 0, stdout: "all\n" })
    const listed = new Set(looks)
    return { none, missing: Array.from({ length: times }, (_, i) => path.join(dir, `given/${i}/x`)).filter((file) => !listed.has(file)) }
  }

  it.each<readonly [string, string]>([
    ["moves a link over it", "rename(link, name);"],
    ["exchanges it with a link", "renameat2(AT_FDCWD, link, AT_FDCWD, name, RENAME_EXCHANGE);"],
    ["removes it and makes a link", "unlink(name); symlink(given, name);"],
    ["exchanges its folder with a link", "renameat2(AT_FDCWD, to, AT_FDCWD, folder, RENAME_EXCHANGE);"],
    ["removes it by way of a link to its folder", 'char by[512]; snprintf(by, 512, "%s/own/by%d", base, i); symlink(folder, by); strcat(by, "/x"); unlink(by); symlink(given, name);'],
    ["moves its folder away from an open folder", 'char own[512], one[32], two[32]; snprintf(own, 512, "%s/own", base); snprintf(one, 32, "%d/", i); snprintf(two, 32, "to%d", i); int at = open(own, O_PATH); renameat2(at, two, at, one, RENAME_EXCHANGE); close(at);'],
  ])("what a program reads is in the list also when another thread, in the same moment, %s (T-P6-855)", (_, change) => {
    expect(race(1000, change).missing).toEqual([])
  })

  describe.each([
    ["an open", "open(path, O_RDONLY)", "openat(dir, path, O_RDONLY)"],
    ["a look", "looks(AT_FDCWD, path)", "looks(dir, path)"],
  ])("by whatever path %s comes to a file that another thread replaces in the same moment (T-P6-855)", (_, by, byFolder) => {
    const at = (text: string) => `char path[600]; snprintf(path, 600, ${text});`
    const IN_OWN = 'char own[512]; snprintf(own, 512, "%s/own", base); chdir(own);'
    const OPEN_OWN = 'char own[512]; snprintf(own, 512, "%s/own", base); dir = open(own, O_PATH);'
    const COVERED = "rename(link, name);"
    const PROC = expect.stringContaining("looks at a file through /proc")
    const check = (change: string, before: string, opens: string, none: unknown) => {
      const found = race(300, change, before, opens)
      // In the list, or without a key: never neither.
      expect(found.none).toEqual(none)
      if (found.none === null) expect(found.missing).toEqual([])
    }

    it.each([
      ["with dots and two slashes", at('"%s/given/../own//./%d/x", base, i'), by, null],
      ["of a link to the file", `${at('"%s/own/via%d", base, i')} symlink(name, path);`, by, null],
      ["from the current folder", at('"%d/x", i') + IN_OWN, by, null],
      ["from an open folder", at('"%d/x", i') + OPEN_OWN, byFolder, null],
      ["by /proc/self/cwd", at('"/proc/self/cwd/%d/x", i') + IN_OWN, by, PROC],
      ["by /proc/self/fd", OPEN_OWN + at('"/proc/self/fd/%d/%d/x", dir, i'), by, PROC],
    ])("one %s", (_, before, opens, none) => {
      check(COVERED, before, opens, none)
      check("renameat2(AT_FDCWD, to, AT_FDCWD, folder, RENAME_EXCHANGE);", before, opens, none)
    })

    it("one from the folder of the file", () => {
      check(COVERED, at('"x"') + "chdir(folder);", by, null)
    })

    // An open file says itself where it is. Of another look nobody can tell which of the two folders it began at.
    const replaced = by.startsWith("open") ? null : expect.stringContaining("starts from a folder that another thread replaced in that moment")
    it.each([
      ["the current folder", "chdir(given_folder);", "chdir(folder);", by],
      ["the open folder", "int other = open(given_folder, O_PATH); dup2(other, dir); close(other);", "dir = open(folder, O_PATH);", byFolder],
    ])("one from a folder, when what is replaced is %s", (_, change, before, opens) => {
      check(change, at('"x"') + before, opens, replaced)
    })
  })

  it.each([
    ["lists it", "syscall(SYS_getdents64, dir, text, sizeof text); lseek(dir, 0, SEEK_SET);"],
    ["makes a folder in it", 'mkdirat(dir, "made", 0700);'],
    ["removes something in it", 'unlinkat(dir, "gone", 0);'],
    ["moves something out of it", 'renameat(dir, "gone", AT_FDCWD, whole);'],
    ["moves something into it", 'renameat(AT_FDCWD, whole, dir, "gone");'],
    ["makes a second name in it", 'linkat(AT_FDCWD, whole, dir, "gone", 0);'],
    ["makes a link in it", 'symlinkat("x", dir, "gone/x");'],
    ["asks how full its disk is", "fstatfs(dir, &disk);"],
    ["does it by a path from the current folder", 'mkdir("made", 0700);', "fchdir(first);", "fchdir(second);"],
    ["lists it, when its number was not open before", "close(dir); syscall(SYS_getdents64, dir, text, sizeof text);", "dup2(first, dir);", ""],
  ])("no key: a program %s, and another thread puts another folder in its place meanwhile (T-P6-855)", (_, does, one = "dup2(first, dir);", other = "dup2(second, dir);") => {
    // The other thread changes it all the time, so some of the 2,000 calls see it change. Whether one does is chance: where the number is opened anew, 1 run in 15 had none on a full
    // machine. There the other thread waits longer, so that the recorder finds the number closed more often (none of 250 runs without a change, before 3 of 250).
    const pause = other === "" ? 20_000 : 3_000
    writeFileSync(path.join(dir, "folders.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <sys/stat.h>
#include <sys/statfs.h>
#include <sys/syscall.h>
#include <unistd.h>
static atomic_int over;
static int dir, first, second;
static void *changes(void *none) {
  while (!atomic_load(&over)) {
    ${one}
    for (volatile int i = 0; i < ${pause}; i++) continue;
    ${other}
    for (volatile int i = 0; i < ${pause}; i++) continue;
  }
  return none;
}
int main(int count, char **words) {
  pthread_t thread;
  char text[4096], *whole = words[3];
  struct statfs disk;
  first = open(words[1], O_RDONLY), second = open(words[2], O_RDONLY), dir = dup(first);
  pthread_create(&thread, NULL, changes, NULL);
  for (int i = 0; i < 2000; i++) { ${does} }
  atomic_store(&over, 1);
  pthread_join(thread, NULL);
}
`)
    outputOf("cc", ["-w", "-O1", "-pthread", "-o", path.join(dir, "folders"), path.join(dir, "folders.c")])
    for (const name of ["one", "two"]) mkdirSync(path.join(dir, "in", name), { recursive: true })
    const runs = []
    do {
      const { status, none } = trace(`${path.join(dir, "folders")} ${path.join(dir, "in/one")} ${path.join(dir, "in/two")} ${path.join(dir, "in/nothing")}`)
      runs.push({ status, none })
    } while (runs.at(-1)!.none === null && runs.length < 3)
    expect(runs.at(-1)).toEqual({ status: 0, none: expect.stringContaining("starts from a folder that another thread replaced in that moment") })
  })

  /** The recorder, which also writes "interrupted" whenever it holds a thread: a row in which it should do that is empty when it never does. */
  const sayingTracer = (...options: string[]): string => {
    const by = path.join(dir, "says")
    outputOf("cc", ["-O2", "-DSAY_INTERRUPTS", ...options, "-o", by, fileURLToPath(new URL("../scripts/lib/test-record-trace.c", import.meta.url))])
    return by
  }

  /** The runs of `program` up to the first in which the recorder held a thread, ten at most. Whether it comes to that is chance: about 1 run in 150 of 3,000 moves has none. Each run must be right. */
  const untilHeld = (program: string, by: string): readonly { readonly status: number | null; readonly stdout: string; readonly isHeld: boolean }[] => {
    const runs = []
    do {
      const { status, stdout, stderr } = trace(program, { by })
      runs.push({ status, stdout, isHeld: stderr.includes("interrupted") })
    } while (!runs.at(-1)!.isHeld && runs.length < 10)
    return runs
  }

  it("an open that waits for a thread is no reason to hold that thread when it moves a file: a pipe, and a file under a lease (T-P6-855)", () => {
    writeFileSync(path.join(dir, "held.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <pthread.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>
static atomic_int opened;
static void *opens(void *name) {
  close(open(name, O_RDONLY));
  atomic_store(&opened, 1);
  return NULL;
}
static void moves(void) {
  for (int i = 0; i < 50; i++) rename(i % 2 ? "b/one.txt" : "b/three.txt", i % 2 ? "b/three.txt" : "b/one.txt");
}
int main(void) {
  pthread_t other;
  // Only an open by a whole path has one stop.
  char leased[4096];
  if (realpath("a/one.txt", leased) == NULL) return 1;
  struct timespec begin, end;
  signal(SIGIO, SIG_IGN);
  clock_gettime(CLOCK_MONOTONIC, &begin);
  mkfifo("../own/pipe", 0600);
  pthread_create(&other, NULL, opens, "../own/pipe");
  usleep(200000);
  moves();
  printf("%d", atomic_load(&opened));
  close(open("../own/pipe", O_WRONLY));
  pthread_join(other, NULL);
  atomic_store(&opened, 0);
  int file = open(leased, O_RDWR);
  if (fcntl(file, F_SETLEASE, F_WRLCK) != 0) return 1;
  pthread_create(&other, NULL, opens, leased);
  usleep(200000);
  moves();
  printf("%d", atomic_load(&opened));
  fcntl(file, F_SETLEASE, F_UNLCK);
  pthread_join(other, NULL);
  clock_gettime(CLOCK_MONOTONIC, &end);
  puts(end.tv_sec - begin.tv_sec < 8 ? " soon" : " late");
}
`)
    outputOf("cc", ["-pthread", "-o", path.join(dir, "held"), path.join(dir, "held.c")])
    const { status, stdout, stderr, log } = trace(path.join(dir, "held"), { by: sayingTracer() })
    expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: "00 soon\n", stderr: expect.stringContaining("interrupted") })
    expect(log).not.toContain("\0late\0")
  })

  it("who removes or moves a file waits for a thread that looked at a path with that name in it, and for no other one (T-P6-855)", () => {
    const by = sayingTracer()
    // One thread looks at a file and then computes, again and again. The other one makes a file and takes it away. The names have other bytes behind them, up to the end of their page.
    put("a/\u00e9.txt", "")
    writeFileSync(path.join(dir, "beside.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
static atomic_int over, looked;
static char one[4096];
static void *looks(void *none) {
  struct stat found;
  while (!atomic_load(&over)) {
    stat(one, &found);
    atomic_fetch_add(&looked, 1);
    for (volatile int i = 0; i < 300000; i++) continue;
  }
  return none;
}
int main(int count, char **words) {
  pthread_t other;
  char *name = strcpy(memset(mmap(NULL, 8192, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0), 'z', 8192), words[2]);
  if (realpath(words[3], one) == NULL) return 1;
  pthread_create(&other, NULL, looks, NULL);
  for (int i = 0; i < 300; i++) {
    for (int seen = atomic_load(&looked); atomic_load(&looked) == seen;) continue;
    if (strcmp(words[1], "link") == 0) { link("b/three.txt", name); unlink(name); continue; }
    if (strcmp(words[1], "from") == 0) { rename("b/three.txt", name), rename(name, "b/three.txt"); continue; }
    if (strcmp(words[1], "folder") == 0) { mkdir(name, 0700), rmdir(name); continue; }
    if (strcmp(words[1], "away") == 0) { mkdir(name, 0700), rename(name, "b/gone"), rmdir("b/gone"); continue; }
  }
  atomic_store(&over, 1);
  pthread_join(other, NULL);
}
`)
    outputOf("cc", ["-w", "-O1", "-pthread", "-o", path.join(dir, "beside"), path.join(dir, "beside.c")])
    const waits = (way: string, name: string, looked = "a/one.txt"): boolean => {
      const { status, stderr } = trace(`${path.join(dir, "beside")} ${way} "${name}" ${looked}`, { by })
      expect({ status, other: stderr.replaceAll("interrupted\n", "") }).toEqual({ status: 0, other: "" })
      return stderr !== ""
    }
    // The name is a part of the path, whole: the file or a folder on the way.
    expect(["b/one.txt", "b/a"].map((name) => ["link", "from", "folder", "away"].map((way) => waits(way, name)))).toEqual(Array(2).fill(Array(4).fill(true)))
    expect(["b/a//", "b/one//"].map((name) => waits("folder", name))).toEqual([true, false])
    expect(["b/one", "b/one.txt2", "b/e.txt"].map((name) => ["link", "from", "folder", "away"].map((way) => waits(way, name)))).toEqual(Array(3).fill(Array(4).fill(false)))
    // Some folders take these for one name. And a path that ends with no name can mean any.
    expect(["b/ONE.txt", "b/A", "b/\u00e9", "b/other~1", "b/other.", "b/other "].map((name) => waits("folder", name))).toEqual(Array(6).fill(true))
    expect(waits("folder", "b/other", "a/\u00e9.txt")).toBe(true)
    expect(waits("folder", "b/.")).toBe(true)
  })

  it("no call of another thread ends early because a file was moved (T-P6-855)", () => {
    writeFileSync(path.join(dir, "waits.c"), `#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/epoll.h>
#include <sys/stat.h>
static atomic_int over;
static void *move(void *none) {
  for (int i = 0; i < 3000; i++) rename(i % 2 ? "b/one.txt" : "b/three.txt", i % 2 ? "b/three.txt" : "b/one.txt");
  atomic_store(&over, 1);
  return none;
}
int main(void) {
  struct epoll_event event;
  struct stat found;
  pthread_t other;
  int set = epoll_create1(0), early = 0, asked = 0;
  char one[4096];
  if (realpath("a/one.txt", one) == NULL) return 1;
  pthread_create(&other, NULL, move, NULL);
  for (; !atomic_load(&over); asked++) {
    stat(one, &found);
    if (epoll_wait(set, &event, 1, 1) < 0) early++;
  }
  pthread_join(other, NULL);
  printf("%s, ended early: %d\\n", asked > 10 ? "asked" : "too seldom", early);
}
`)
    outputOf("cc", ["-pthread", "-o", path.join(dir, "waits"), path.join(dir, "waits.c")])
    const runs = untilHeld(path.join(dir, "waits"), sayingTracer())
    for (const run of runs) expect(run).toMatchObject({ status: 0, stdout: "asked, ended early: 0\n" })
    expect(runs.at(-1)).toMatchObject({ isHeld: true })
  })

  it("a signal that comes while a waiting thread is held ends its wait, and nothing else does, as it is without the recorder (T-P6-855)", () => {
    // The signal is blocked outside of `epoll_pwait`, so it cannot be missed. This recorder holds the thread for 2 ms, or the signal would seldom come just then.
    writeFileSync(path.join(dir, "signal.c"), `#define _GNU_SOURCE
#include <pthread.h>
#include <signal.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/epoll.h>
#include <sys/stat.h>
#include <unistd.h>
static atomic_int over, turn, came;
static pthread_t first;
static void comes(int number) { (void)number, atomic_store(&came, 1); }
static void *moves(void *none) {
  for (int i = 0; !atomic_load(&over); i++) rename(i % 2 ? "b/one.txt" : "b/three.txt", i % 2 ? "b/three.txt" : "b/one.txt");
  return none;
}
static void *sends(void *none) {
  for (int sent = 0; !atomic_load(&over);) {
    if (atomic_load(&turn) == sent) continue;
    sent = atomic_load(&turn);
    usleep(rand() % 3000);
    pthread_kill(first, SIGUSR1);
  }
  return none;
}
int main(void) {
  struct sigaction action = {.sa_handler = comes};
  sigset_t blocked, before;
  pthread_t others[2];
  char one[4096];
  struct stat found;
  struct epoll_event event;
  int set = epoll_create1(0), missed = 0, early = 0;
  sigaction(SIGUSR1, &action, NULL);
  sigemptyset(&blocked);
  sigaddset(&blocked, SIGUSR1);
  first = pthread_self();
  pthread_sigmask(SIG_BLOCK, &blocked, &before);
  if (realpath("a/one.txt", one) == NULL) return 1;
  pthread_create(&others[0], NULL, moves, NULL);
  pthread_create(&others[1], NULL, sends, NULL);
  for (int i = 1; i <= 1500 && missed < 3 && early < 3; i++) {
    atomic_store(&came, 0);
    atomic_store(&turn, i);
    stat(one, &found);
    int ended = epoll_pwait(set, &event, 1, 3000, &before);
    if (ended == 0) missed++;
    // Then the signal of this round is still to come, and this waits for it.
    if (ended < 0 && !atomic_load(&came)) early++, epoll_pwait(set, &event, 1, 3000, &before);
  }
  atomic_store(&over, 1);
  pthread_join(others[0], NULL);
  pthread_join(others[1], NULL);
  printf("missed: %d, ended early: %d\\n", missed, early);
}
`)
    outputOf("cc", ["-w", "-pthread", "-o", path.join(dir, "signal"), path.join(dir, "signal.c")])
    const runs = untilHeld(path.join(dir, "signal"), sayingTracer("-DHOLD_US=2000"))
    for (const run of runs) expect(run).toMatchObject({ status: 0, stdout: "missed: 0, ended early: 0\n" })
    expect(runs.at(-1)).toMatchObject({ isHeld: true })
  })

  it("a call that is newer than the table is not there", () => {
    writeFileSync(path.join(dir, "new.c"), "#include <errno.h>\n#include <unistd.h>\nint main(void) { return syscall(470, 0, 0, 0, 0) == -1 && errno == ENOSYS && syscall(511) == -1 && errno == ENOSYS ? 0 : 1; }\n")
    outputOf("cc", ["-o", path.join(dir, "new"), path.join(dir, "new.c")])
    expect(trace(path.join(dir, "new")).status).toBe(0)
  })

  it("a call by another table of numbers ends the program, and only one to the keyrings is answered as if it were not there (T-P6-575)", () => {
    // `old <number>` calls by the table of the 32-bit x86, `x32 <number>` by that of x32.
    writeFileSync(path.join(dir, "table.c"), `#include <errno.h>
#include <stdlib.h>
#include <unistd.h>
int main(int count, char **words) {
  long number = atol(words[2]), answer;
  if (words[1][0] == 'x') return syscall(0x40000000 + number, 0, 0, 0, 0, 0) == -1 && errno == ENOSYS ? 42 : 43;
  __asm__ volatile("int $0x80" : "=a"(answer) : "a"(number), "b"(0), "c"(0), "d"(0), "S"(0), "D"(0) : "r8", "r9", "r10", "r11", "memory");
  return (int)answer == -ENOSYS ? 42 : 43;
}
`)
    outputOf("cc", ["-o", path.join(dir, "table"), path.join(dir, "table.c")])
    const ends = (table: string, numbers: readonly number[]): readonly (number | null)[] => numbers.map((number) => trace(`${path.join(dir, "table")} ${table} ${number}`).status)
    // 159: stopped by SIGSYS. 5 and 2 open a file; the others stand beside the three.
    expect(ends("old", [5, 1, 285, 286, 287, 288, 289])).toEqual([159, 159, 159, 42, 42, 42, 159])
    expect(ends("x32", [2, 60, 247, 248, 249, 250, 251])).toEqual([159, 159, 159, 42, 42, 42, 159])
  })

  it("io_uring, whose opens nobody would see, is not there", () => {
    writeFileSync(path.join(dir, "ring.c"), "#include <errno.h>\n#include <sys/syscall.h>\n#include <unistd.h>\nint main(void) { char b[256] = {0}; return syscall(SYS_io_uring_setup, 1, b) == -1 && errno == ENOSYS ? 0 : 1; }\n")
    outputOf("cc", ["-o", path.join(dir, "ring"), path.join(dir, "ring.c")])
    expect(trace(path.join(dir, "ring")).status).toBe(0)
  })

  it("what is made or removed behind a link in its path counts at its own place", () => {
    symlinkSync("../a", path.join(root, "b/folder"))
    const { looks, lists, none } = trace(`${gnu("mkdir")} b/folder/new; ls a/new; ${gnu("rm")} b/folder/one.txt`)
    expect(looks).toContain("a/one.txt")
    expect(looks.filter((name: string) => name.startsWith("b/folder/") || name.startsWith("a/new"))).toEqual([])
    expect(lists).not.toContain("a/new")
    expect(none).toBe("removes a file it did not write")
  })

  it("an open folder can be the root of a path (openat2): its links and its `..` stay in it", () => {
    symlinkSync("/two.txt", path.join(root, "a/link"))
    writeFileSync(path.join(dir, "in-root.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <linux/openat2.h>
#include <sys/syscall.h>
#include <unistd.h>
int main(int count, char **names) {
  struct open_how how = {.flags = O_RDONLY, .resolve = RESOLVE_IN_ROOT};
  for (int i = 2; i < count; i++) if (syscall(SYS_openat2, open(names[1], O_PATH), names[i], &how, sizeof how) < 0) write(1, "none\\n", 5);
}
`)
    expect(runCommand("cc", ["-o", path.join(dir, "in-root"), path.join(dir, "in-root.c")]).code).toBe(0)
    const { looks, none, stdout } = trace(`${path.join(dir, "in-root")} a /one.txt ../../link /nope.txt`)
    expect(stdout).toBe("none\n")
    expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "a/link", "a/two.txt", "a/nope.txt"]))
    expect(looks.filter((name: string) => /^\/(?:one|two|nope|link)/.test(name))).toEqual([])
    expect(none).toBeNull()
  })

  it("the interpreter of a script, that of an interpreter, and the loader of a program are inputs: the kernel opens them itself", () => {
    copyFileSync(realpathSync("/bin/sh"), path.join(root, "a/shell"))
    chmodSync(path.join(root, "a/shell"), 0o755)
    put("a/first", `#! ${root}/a/shell\n`, 0o755)
    put("a/near", "#!a/shell\n", 0o755)
    put("b/second", `#!${root}/a/first -x\n`, 0o755)
    const { looks, none, status } = trace("b/second")
    expect(status).toBe(0)
    expect(looks).toEqual(expect.arrayContaining(["a/first", "a/shell", "b/second"]))
    expect(trace("a/near").looks, "from the current folder").toContain("a/shell")
    // An open file, by a name that means another process where the tracer looks. (`sh` can be dash, which takes a number of one digit only.)
    for (const name of ["/proc/self/fd/9", "/dev/fd/9"]) {
      const open = trace(`exec 9<a/first; env ${name}`)
      expect([open.status, open.none], name).toEqual([0, null])
      expect(open.looks, name).toContain("a/shell")
    }
    expect(looks.some((name: string) => /\/ld[-.\w]*\.so\.\d+$/.test(name)), "the loader").toBe(true)
    expect(none).toBeNull()
  })

  it.skipIf(process.getuid?.() === 0)("no key: a program that starts and cannot be read, so nobody knows what else the kernel opened for it", () => {
    copyFileSync(realpathSync("/bin/sh"), path.join(root, "a/shell"))
    chmodSync(path.join(root, "a/shell"), 0o111)
    // Nor can the paths of its own calls be read, so what it starts is not known either.
    expect(trace("a/shell -c /bin/true").none).toBe([`${root}/a/shell`, "?"].map((file) => `starts a file by a program that the kernel does not name (${file})`).join("; "))
  })

  it.runIf(overlays && !(ownMounts && nestedMounts))("the rows that need mounts of a program without `bwrap`, or inside one of `bwrap`, are left out because AppArmor forbids them", () => {
    expect(readFileSync("/proc/sys/kernel/apparmor_restrict_unprivileged_userns", "utf8").trim()).toBe("1")
  })

  describe.runIf(overlays)("a program with mounts of its own", () => {
    const SYSTEM = "--ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib64 /lib64 --proc /proc --dev /dev --tmpfs /tmp"
    /** Runs `script` behind mounts that hold the programs of the system and what `mounts` names. */
    const behind = (mounts: string, script: string, before = "") => trace(`${before} bwrap --unshare-all ${SYSTEM} ${mounts} sh -c '${script}'`)
    const inTree = (names: readonly string[]) => names.filter((name) => !name.startsWith("/"))

    beforeEach(() => put("b/one.txt", "the other one\n"))

    it("a folder that is mounted on another path: what was read is written down, and what is at that path here is not", () => {
      const { looks, lists, none, stdout } = behind(`--ro-bind ${root}/a ${root}/b --chdir ${root}/b`, "cat one.txt; test -e none.txt; test -e deep/none; ls . > /dev/null")
      expect(stdout).toBe("1\n")
      expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "a/none.txt", "a/deep/none"]))
      expect(inTree(looks).filter((name) => name.startsWith("b"))).toEqual([])
      expect(lists).toContain("a")
      expect(lists).not.toContain("b")
      expect(none).toBeNull()
    })

    it("the same path inside and outside, in one run", () => {
      const { looks, stdout } = behind(`--ro-bind ${root}/a ${root}/b`, `cat ${root}/b/one.txt`, "cat b/one.txt;")
      expect(stdout).toBe("the other one\n1\n")
      expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "b/one.txt"]))
    })

    it("a single file on another path, also over one of `/proc`; a folder of the name `/proc`", () => {
      const one = behind(`--ro-bind ${root}/a/one.txt /data/x --ro-bind ${root}/a/two.txt /proc/cpuinfo`, "cat /data/x /proc/cpuinfo")
      expect(one).toMatchObject({ stdout: "1\n2\n", none: null, looks: expect.arrayContaining(["a/one.txt", "a/two.txt"]) })
      const named = trace(`bwrap ${SYSTEM.replace("--proc /proc", `--ro-bind ${root}/a /proc`)} cat /proc/one.txt`)
      expect(named).toMatchObject({ stdout: "1\n", looks: expect.arrayContaining(["a/one.txt"]) })
    })

    it("a new /proc says what the one here says, wherever it is", () => {
      expect(behind("", `${gnu("cat")} /proc/cpuinfo /proc/self/mountinfo /proc/sys/kernel/ostype > /dev/null`).none).toBeNull()
      expect(behind("", "cat /proc/loadavg").none).toContain("reads how busy the machine is (/proc/loadavg)")
      expect(behind("--proc /data", "cat /data/loadavg").none).toContain("reads how busy the machine is (/proc/loadavg)")
      const listing = "lists the processes of the machine"
      expect(trace("bwrap --dev-bind / / --proc /tmp ls /tmp").none).toContain(listing)
      expect(trace("bwrap --dev-bind / / --unshare-pid ls /proc").none).toContain(listing)
      expect(behind("--proc /data", "ls /data /proc").none, "the processes there are those of the run").toBeNull()
      expect(behind(`--ro-bind ${root}/a /data --chdir /data`, "cat /proc/self/cwd/one.txt").none).toContain("looks at a file through /proc")
    })

    it("a file that is mounted over one of a process: found under its number, and no key under `/proc/self`, where nobody can say it", () => {
      const over = `--as-pid-1 --ro-bind ${root}/a/one.txt /proc/1/comm`
      expect(behind(over, `${gnu("cat")} /proc/1/comm`)).toMatchObject({ stdout: "1\n", none: null, looks: expect.arrayContaining(["a/one.txt"]) })
      expect(behind(over, "read -r x < /proc/self/comm; echo $x")).toMatchObject({ stdout: "1\n", none: expect.stringContaining("(/proc/self/comm)") })
    })

    it("a mounted folder that gets another name: the next look is at the new one", () => {
      const { looks, stdout, none } = behind(`--bind ${root} ${root} --ro-bind ${root}/a /data`, `cat /data/one.txt; mv ${root}/a ${root}/c; cat /data/two.txt`)
      expect(stdout).toBe("1\n2\n")
      expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "a"]))
      expect(none).toBe("moves a folder of the repository; removes a file it did not write")
    })

    it.runIf(ownMounts)("no key: a program that enters the mounts of another one, and one that got an open folder from behind other mounts", () => {
      expect(trace("unshare -rm nsenter --mount=/proc/self/ns/mnt true").none).toContain("whose place here is not known (/)")
      writeFileSync(path.join(dir, "shared.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <sched.h>
#include <signal.h>
#include <sys/mount.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <unistd.h>
int main(void) {
  char b[9];
  /* The child has the same open files, and mounts of its own. */
  int child = syscall(SYS_clone, CLONE_FILES | SIGCHLD, 0, 0, 0, 0), status;
  if (child == 0) _exit(unshare(CLONE_NEWUSER | CLONE_NEWNS) != 0 || mount("a", "/mnt", 0, MS_BIND, 0) != 0 || dup2(open("/mnt", O_RDONLY), 9) != 9 || mount("b/none", "/mnt", 0, MS_BIND, 0) == 0);
  waitpid(child, &status, 0);
  int file = openat(9, "one.txt", O_RDONLY);
  return status != 0 || write(1, b, read(file, b, 9)) != 2;
}
`)
      expect(runCommand("cc", ["-o", path.join(dir, "shared"), path.join(dir, "shared.c")]).code).toBe(0)
      expect(trace(path.join(dir, "shared"))).toMatchObject({ stdout: "1\n", looks: expect.arrayContaining(["a", "b/none"]), none: expect.stringMatching(/whose place here is not known \(\/proc\/\d+\/fd\/9\)/) })
    })

    it.each([
      ["its open file is written", "echo new > /proc/$pid/fd/7"],
      ["its open file is read", "cat /proc/$pid/fd/7 > /dev/null"],
      ["its open file is looked at", "stat -L -c %s /proc/$pid/fd/7 > /dev/null"],
      ["the program that it runs is read", "cat /proc/$pid/exe > /dev/null"],
      ["its current folder is entered", "cd /proc/$pid/cwd && test -e one.txt"],
    ])("no key: what a program behind mounts has, reached through its /proc: %s", (_, script) => {
      // Its `b` is the folder `a` of here, and so are the program that it runs and the folder where it is.
      copyFileSync(realpathSync("/bin/sleep"), path.join(root, "a/sleep"))
      chmodSync(path.join(root, "a/sleep"), 0o755)
      const { none, stderr } = trace(`bwrap --dev-bind / / --bind ${root}/a ${root}/b --chdir ${root}/b sh -c 'exec 7<>one.txt; echo $$ > "$OWN/pid"; exec ./sleep 1' & until grep -q . "$OWN/pid" 2>/dev/null; do sleep 0.01; done; sleep 0.2; pid=$(cat "$OWN/pid"); ${script}; wait`)
      expect(stderr).toBe("")
      expect(none).toContain("whose place here is not known")
    })

    it.runIf(ownMounts).each(["cat", "stat -L -c %s"])("no key: the same between two programs with mounts of their own: %s", (look) => {
      const { stderr, none } = trace(`unshare -rm sh -c 'unshare -m sh -c "mount --bind a b; exec 7<b/one.txt; echo \\$\\$ > $OWN/pid; exec sleep 1" & until grep -q . $OWN/pid 2>/dev/null; do sleep 0.01; done; ${look} /proc/$(cat $OWN/pid)/fd/7 > /dev/null; wait'`)
      expect(stderr).toBe("")
      expect(none).toContain("whose place here is not known")
    })

    it.runIf(ownMounts)("every link on the paths of a call that changes the mounts", () => {
      symlinkSync("../b", path.join(root, "a/link"))
      writeFileSync(path.join(dir, "links.c"), `#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <sched.h>
#include <string.h>
#include <sys/mount.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>
#define TREE(call, ...) syscall(call, AT_FDCWD, "a/link", 1, ##__VA_ARGS__)
int main(int count, char **v) {
  char b[64], wide[64] = "";
  if (unshare(CLONE_NEWUSER | CLONE_NEWNS) != 0 || mount("none", "/mnt", "tmpfs", 0, 0) != 0) return 2;
  int tree;
  switch (v[1][0]) {
  case 't': return mount("a", "a/link", 0, MS_BIND, 0) != 0 || open("b/one.txt", O_RDONLY) < 0;
  case 'u': return mount("a", "b", 0, MS_BIND, 0) != 0 || umount2("a/link", MNT_DETACH) != 0;
  case 'o':
    tree = TREE(428);
    return tree < 0 || syscall(429, tree, "", AT_FDCWD, "/mnt", 4) != 0 || open("/mnt/one.txt", O_RDONLY) < 0;
  case 'm':
    tree = syscall(428, AT_FDCWD, "a", 1);
    return tree < 0 || syscall(429, tree, "", AT_FDCWD, "a/link", 0x14) != 0;
  case 'a':
    tree = TREE(467, wide, 32);
    /* Linux has it since 6.15. */
    if (tree < 0 && errno == ENOSYS) return 4;
    return tree < 0 || openat(tree, "one.txt", O_RDONLY) < 0;
  case 'p': return syscall(SYS_pivot_root, "a/link", "a") == 0;
  case 'b': return syscall(SYS_pivot_root, "a", "a/link") == 0;
  case 'c': return chroot("a/link") != 0;
  case 's': return syscall(442, AT_FDCWD, "a/link", 0, wide, 32) && 0;
  }
  return 3;
}
`)
      expect(runCommand("cc", ["-o", path.join(dir, "links"), path.join(dir, "links.c")]).code).toBe(0)
      for (const way of ["target", "umount", "open", "move", "attr", "pivot", "before the pivot", "chroot", "set"]) {
        const { looks, none, status } = trace(`${dir}/links ${way[0]}`)
        expect(looks, way).toContain("a/link")
        if (way === "attr" && status === 4) continue
        expect(status, way).toBe(0)
        // Nobody can say where a file in a tree lies that is mounted nowhere.
        if (way === "attr") expect(none, way).toContain("whose place here is not known")
        else expect(none, way).toBeNull()
      }
    })

    it.runIf(ownMounts)("a path with `..` while another program renames a file: the kernel says that it has to be asked again", () => {
      symlinkSync("../b", path.join(root, "a/link"))
      writeFileSync(path.join(dir, "busy.c"), `#include <stdio.h>
#include <time.h>
int main(int count, char **v) {
  time_t end = time(0) + 20;
  fclose(fopen(v[1], "w"));
  puts("ready");
  fflush(stdout);
  while (time(0) < end && rename(v[1], v[2]) == 0 && rename(v[2], v[1]) == 0) {}
}
`)
      writeFileSync(path.join(dir, "often.c"), `#define _GNU_SOURCE
#include <fcntl.h>
#include <sched.h>
#include <sys/mount.h>
#include <unistd.h>
int main(void) {
  if (unshare(CLONE_NEWUSER | CLONE_NEWNS) != 0 || mount("none", "/mnt", "tmpfs", 0, 0) != 0) return 2;
  for (int i = 0; i < 2000; i++) if (access("a/link/three.txt", F_OK) != 0) return 1;
  return 0;
}
`)
      for (const name of ["busy", "often"]) expect(runCommand("cc", ["-o", path.join(dir, name), path.join(dir, `${name}.c`)]).code).toBe(0)
      mkdirSync(path.join(dir, "names"))
      // It is outside the traced run. It ends when its folder has another name, or by itself: no signal, since its number can be that of another program by then.
      const ran = runCommand("bash", ["-c", `${dir}/busy ${dir}/names/x ${dir}/names/y > ${dir}/ready & until grep -q ready ${dir}/ready; do sleep 0.01; done; ${tracer} ${dir}/log ${dir}/often; answer=$?; mv ${dir}/names ${dir}/gone; wait; exit $answer`], { cwd: root })
      expect(ran.code, ran.stderr).toBe(0)
      const { looks, none } = readLog(readFileSync(path.join(dir, "log")), { root, own: [], gitFolders: [], tools: [] })
      expect(none).toBeNull()
      expect(looks).toEqual(expect.arrayContaining(["a/link", "b/three.txt"]))
    }, 60_000)

    it.runIf(ownMounts)("no key: a call that mounts on a place that nobody can name, since it tells whether something is there", () => {
      put("a/deep/one.txt", "")
      writeFileSync(path.join(dir, "only.c"), `#include <stdio.h>
#include <sys/mount.h>
int main(int count, char **v) { return puts((count > 2 ? umount2(v[1], 0) : mount("/mnt/from", v[1], 0, MS_BIND, 0)) == 0 ? "there" : "none") < 0; }
`)
      expect(runCommand("cc", ["-o", path.join(dir, "only"), path.join(dir, "only.c")]).code).toBe(0)
      const only = (args: string) => trace(`unshare -rm sh -c 'mount -t tmpfs none /mnt; mkdir /mnt/from /mnt/all; mount -t overlay -o lowerdir=${root}/a:${root}/b none /mnt/all; ${dir}/only ${args}'`)
      for (const [args, said] of [["/mnt/all/deep", "there"], ["/mnt/all/none", "none"], ["/mnt/all/one.txt", "none"], ["/mnt/all/none -", "none"]] as const) {
        const { stdout, none } = only(args)
        expect(stdout, args).toBe(`${said}\n`)
        expect(none, args).toContain("whose place here is not known")
      }
      // A mount is there because it is mounted.
      expect(only("/mnt/all -")).toMatchObject({ stdout: "there\n", none: null })
    })

    it("a tmpfs over a folder: what is written and read there is nothing of here, and hides nothing of here", () => {
      const script = `echo x > ${root}/a/one.txt; cat ${root}/a/one.txt; test -e ${root}/a/two.txt; ls ${root}/a ${root}/b > /dev/null`
      const { looks, lists, none, stdout } = behind(`--ro-bind ${root} ${root} --tmpfs ${root}/a`, script)
      expect(stdout).toBe("x\n")
      expect(inTree(looks).filter((name) => name.startsWith("a/"))).toEqual([])
      expect(lists).toContain("b")
      expect(lists).not.toContain("a")
      expect(none).toBeNull()
      expect(trace(`bwrap ${SYSTEM} --tmpfs ${root}/a sh -c '${script}' 2> /dev/null; cat a/one.txt`).looks).toContain("a/one.txt")
    })

    it("each link on the way, resolved behind the mounts: an absolute one leads to the file there", () => {
      symlinkSync("/data/two.txt", path.join(root, "a/absolute"))
      symlinkSync("/data/b", path.join(root, "a/folder"))
      symlinkSync("../../../../data/folder/three.txt", path.join(root, "b/far"))
      const { looks, none, stdout } = behind(`--ro-bind ${root}/a /data --ro-bind ${root}/b /data/b --symlink /data/folder /tmp/own`, "cat /data/absolute /data/b/far /tmp/own/three.txt; test -e /data/folder/none", "mkdir -p a/b;")
      expect(stdout).toBe("2\n3\n3\n")
      expect(looks).toEqual(expect.arrayContaining(["a/absolute", "a/two.txt", "a/folder", "b/far", "b/three.txt", "b/none"]))
      expect(looks.filter((name: string) => name.startsWith("/data") || name.startsWith("/tmp/own"))).toEqual([])
      expect(none).toBeNull()
    })

    it("paths from the current folder and from an open one, after a relative `chdir`", () => {
      put("a/deep/x", "deep\n")
      const { looks, none, stdout } = behind(`--ro-bind ${root}/a /data --chdir /data`, `cd deep; ${gnu("cat")} x ../one.txt; cd /data; find deep -name x -size +0 | ${gnu("wc")} -l`)
      expect(stdout).toBe("deep\n1\n1\n")
      expect(looks).toEqual(expect.arrayContaining(["a/deep", "a/deep/x", "a/one.txt"]))
      // The `find` of Ubuntu asks for the kind of the file system. What counts here is that each place is known.
      expect([null, "asks how full a disk is"]).toContain(none)
    })

    it.runIf(nestedMounts)("a mount made later, by a program that is behind others already", () => {
      const { looks, none, stdout } = trace(`bwrap --dev-bind / / --ro-bind ${root}/a /tmp sh -c "cat /tmp/one.txt; bwrap --dev-bind / / --ro-bind ${root}/b /tmp cat /tmp/one.txt; cat /tmp/two.txt"`)
      expect(stdout).toBe("1\nthe other one\n2\n")
      expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "b/one.txt", "a/two.txt"]))
      expect(looks).not.toContain("b/two.txt")
      expect(none).toBeNull()
    })

    it.runIf(ownMounts)("no key: a current folder that a mount has covered, and a mounted file that is gone", () => {
      const covered = trace(`unshare -rm sh -c 'cd a; mount --bind ${root}/b ${root}/a; cat one.txt; cat ${root}/a/one.txt'`)
      expect(covered.stdout).toBe("1\nthe other one\n")
      expect(covered.none).toContain("looks behind mounts at a file whose place here is not known")
      const gone = behind(`--bind ${root} ${root} --ro-bind ${root}/a/one.txt /data`, `rm ${root}/a/one.txt; cat /data`)
      expect(gone.stdout).toBe("1\n")
      expect(gone.none).toContain("looks behind mounts at a file whose place here is not known (/data)")
    })

    it("no key: a mounted file that is gone, on a tmpfs that is here too: nothing says that the run made it", () => {
      const memory = realpathSync(mkdtempSync("/dev/shm/tsl-test-record-"))
      try {
        expect(statfsSync(memory).type, "/dev/shm is a tmpfs").toBe(0x01021994)
        writeFileSync(path.join(memory, "f"), "of before\n")
        const { stdout, none } = behind(`--bind ${memory} ${memory} --ro-bind ${memory}/f /data`, `rm ${memory}/f; cat /data`)
        expect(stdout).toBe("of before\n")
        expect(none).toContain("looks behind mounts at a file whose place here is not known (/data)")
      } finally {
        rmSync(memory, { recursive: true, force: true })
      }
    })

    it.runIf(ownMounts)("no key: a file system that is not known, as an overlay", () => {
      const { stdout, none } = trace(`unshare -rm sh -c 'mount -t tmpfs none /mnt; mkdir /mnt/up /mnt/work /mnt/all; mount -t overlay none -o lowerdir=${root}/a,upperdir=/mnt/up,workdir=/mnt/work /mnt/all && cat /mnt/all/one.txt'`)
      if (stdout !== "") expect([stdout, none]).toEqual(["1\n", expect.stringContaining("(/mnt/all/one.txt)")])
      else expect(none).not.toBeUndefined()
    })

    it.runIf(nestedMounts)("of two names of one file, the one that was used, also where another mount shows the other one at its path", () => {
      for (const twin of ["a/twin", "b/twin"]) runCommand("ln", ["a/one.txt", twin], { cwd: root })
      const log = path.join(dir, "log")
      // The tracer has mounts of its own here: `a` is at /mnt, and at its path is `b`. The tree is `/mnt/a` and more for the program.
      const run = runCommand("bwrap", ["--dev-bind", "/", "/", "--tmpfs", "/mnt", "--bind", path.join(root, "a"), "/mnt/x", "--bind", path.join(root, "b"), path.join(root, "a"),
        tracer, log, "bwrap", "--dev-bind", "/", "/", "--ro-bind", "/mnt/x", "/tmp", "cat", "/tmp/twin", "/tmp/one.txt"], { cwd: root, env: { PATH: "/usr/bin:/bin" } })
      expect(run.stdout).toBe("1\n1\n")
      const { looks } = readLog(readFileSync(log), { root })
      expect(looks).toEqual(expect.arrayContaining(["/mnt/x/twin", "/mnt/x/one.txt"]))
      expect(inTree(looks)).toEqual([])
    })

    it.runIf(nestedMounts)("of several places of one file, the one in the worktree", () => {
      const log = path.join(dir, "log")
      const run = runCommand("bwrap", ["--dev-bind", "/", "/", "--tmpfs", "/dev/shm", "--bind", root, "/dev/shm/x", tracer, log, "bwrap", "--dev-bind", "/", "/", "--ro-bind", path.join(root, "a"), "/tmp", "cat", "/tmp/one.txt"], { cwd: root, env: { PATH: "/usr/bin:/bin" } })
      expect(run.stdout).toBe("1\n")
      expect(readLog(readFileSync(log), { root }).looks).toContain("a/one.txt")
    })

    it.runIf(ownMounts)("a folder on the path where a tmpfs was before", () => {
      // The kernel gives a mount the number of one that is gone, when no other mount of the machine took it first. So there are many tries.
      const files = Array.from({ length: 30 }, (_, i) => `a/${i}.txt`)
      put(files[0]!, "x\n")
      const { looks, stdout, none } = trace(`unshare -rm sh -c 'for i in $(seq 0 29); do mount -t tmpfs none /mnt; ls /mnt; umount /mnt; mount --bind a /mnt; test -e /mnt/$i.txt && echo there; umount /mnt; done'`)
      expect(stdout).toBe("there\n")
      expect(looks).toEqual(expect.arrayContaining(files))
      expect(none ?? "").not.toContain("place here")
    })

    it("how full a file system of the run is, and a program under the name of `rm` that asks for it", () => {
      expect(behind("", "stat -f -c %a /tmp").none).toBe("asks how full a disk is")
      writeFileSync(path.join(dir, "full.c"), "#include <fcntl.h>\n#include <sys/vfs.h>\nint main(void) { struct statfs s; return fstatfs(open(\"/tmp\", O_RDONLY), &s); }\n")
      expect(runCommand("cc", ["-o", path.join(dir, "full"), path.join(dir, "full.c")]).code).toBe(0)
      expect(behind(`--ro-bind ${dir}/full /usr/bin/rm`, "rm").none).toBe("asks how full a disk is")
      expect(behind("", `mkdir -p /tmp/t/c; ${gnu("rm")} -r /tmp/t`).none).toBeNull()
    })

    it("the C library counts the processors in /proc/stat where there is no /sys: no question about the load, but any other look at it is one", () => {
      const built = (name: string, body: string) => {
        writeFileSync(path.join(dir, `${name}.c`), `#include <fcntl.h>\n#include <sys/sysinfo.h>\nint main(void) { ${body} }\n`)
        expect(runCommand("cc", ["-o", path.join(dir, name), path.join(dir, `${name}.c`)]).code).toBe(0)
        return behind(`--ro-bind ${dir}/${name} /${name}`, `/${name}`).none
      }
      const load = "reads how busy the machine is (/proc/stat)"
      expect(built("count", "return get_nprocs() < 1;")).toBeNull()
      expect(built("both", 'get_nprocs(); return open("/proc/stat", O_RDONLY) < 0;')).toBe(load)
      expect(built("other", 'open("/sys/devices/system/cpu/online", O_RDONLY); open("/none", O_RDONLY); return open("/proc/stat", O_RDONLY) < 0;')).toBe(load)
      expect(behind("", "cat /proc/stat > /dev/null").none).toBe(load)
    })

    it("a file that is linked into a file system of the run: a look, also when it is not there", () => {
      writeFileSync(path.join(dir, "link.c"), "#include <unistd.h>\nint main(int c, char **v) { return link(v[1], \"/tmp/x\") == 0; }\n")
      expect(runCommand("cc", ["-o", path.join(dir, "link"), path.join(dir, "link.c")]).code).toBe(0)
      const { status, looks, none } = behind(`--ro-bind ${dir}/link /link --ro-bind ${root}/a /data`, "/link /data/one.txt && /link /data/none")
      expect(status).toBe(0)
      expect(looks).toEqual(expect.arrayContaining(["a/one.txt", "a/none"]))
      expect(none).toBeNull()
    })

    it("an open file of the run whose name is gone", () => {
      const { stdout, none } = behind('--bind "$OWN" /own', "echo x > /own/f; exec 3< /own/f; rm /own/f; cat /proc/self/fd/3")
      expect([stdout, none]).toEqual(["x\n", null])
    })

    it("a program that is killed while it looks: what it was not told is no input", () => {
      // Killed at 60 moments: at the entry and at the exit of a call, and while `bwrap` makes its mounts.
      // On a busy machine none of them may get as far as the first look, so there are longer ones, until one says that it has looked.
      // (The `timeout` of uutils ends `bwrap` alone, and the loop behind it goes on.)
      const killed = (after: string) => `${gnu("timeout")} -s KILL ${after} bwrap --unshare-all ${SYSTEM} --ro-bind a /data sh -c 'while :; do test -e /data/none; echo looked; done'`
      const { looks, none } = trace(`for i in 1 2 3 4 5 6; do for j in 0 1 2 3 4 5 6 7 8 9; do ${killed("0.0$i$j")} > /dev/null; done; done; for s in 0.1 0.4 2 10 30; do ${killed("$s")} | grep -q looked && break; done; test -e a/one.txt`, { limitMs: 55_000 })
      expect(none).toBeNull()
      // One by one, so that a red run names the one that is missing.
      expect(looks).toContain("a/none")
      expect(looks).toContain("a/one.txt")
    }, 60_000)

    it("the interpreter of a script that is started as an open file", () => {
      copyFileSync(realpathSync("/bin/sh"), path.join(root, "a/shell"))
      chmodSync(path.join(root, "a/shell"), 0o755)
      put("a/near", "#!/data/shell\n", 0o755)
      for (const own of ["self", "thread-self"]) {
        const { status, looks, none } = behind(`--ro-bind ${root}/a /data`, `exec 9</data/near; env /proc/${own}/fd/9`)
        expect([status, none], own).toEqual([0, null])
        expect(looks, own).toContain("a/shell")
      }
    })

    it("a local socket by its place here", () => {
      writeFileSync(path.join(dir, "peer.c"), "#include <string.h>\n#include <sys/socket.h>\n#include <sys/un.h>\nint main(int c, char **v) { struct sockaddr_un a = {.sun_family = AF_UNIX}; strcpy(a.sun_path, v[1]); connect(socket(AF_UNIX, SOCK_STREAM, 0), (void *)&a, sizeof a); return c - 2; }\n")
      expect(runCommand("cc", ["-o", path.join(dir, "peer"), path.join(dir, "peer.c")]).code).toBe(0)
      const connect = (mounts: string, to: string) => behind(`--ro-bind ${dir}/peer /peer ${mounts}`, `/peer ${to}`).none
      expect(present(connect(`--ro-bind ${root}/a /data`, "/data/s")).replaceAll(root, "ROOT")).toBe("connects (unix:ROOT/a/s)")
      expect(connect("", "/tmp/s")).toBeNull()
      expect(connect("", "s")).toContain("whose place here is not known")
    })

    it("a write into a folder that is mounted elsewhere counts at its own place", () => {
      const { none, looks } = behind(`--bind ${root}/a /data --bind "$OWN" /own`, `echo x > /own/f; cat /own/f; echo y > /data/new; cat /data/new; cat /data/one.txt; ${gnu("rm")} /data/two.txt`)
      expect(none).toBe("removes a file it did not write")
      expect(inTree(looks).filter((name) => name.startsWith("a/"))).toEqual(["a/one.txt", "a/two.txt"])
    })
  })

  it("a log that ends in the middle of a line gives no key", () => {
    expect(readLog(Buffer.from("r\x000\0/x\0"), { root }).none).toBe("the log of the run is not whole")
  })
})

describe("from a log to a list", () => {
  type Row = readonly [operation: string, error: number, file: string, end?: string]
  const log = (rows: readonly Row[]) => Buffer.from(rows.map(([operation, error, file, end = ""]) => `${operation}\0${error}\0${file}\0${end}\0`).join(""))
  const read = (...rows: Row[]) => readLog(log(rows), { root: "/r/tree", own: ["/r/own"], gitFolders: ["/r/main/.git"], tools: ["/opt/lean"] })

  it("leaves out what every key has: the packages, the tools, the machine", () => {
    const found = read(["r", 0, "/r/tree/node_modules/a/x.js"], ["r", 0, "/r/tree/packages/p/node_modules/b/y.js"], ["r", 0, "/opt/lean/bin/lean"], ["r", 0, "/proc/self/maps"], ["s", 0, "/sys/devices"], ["r", 0, "/dev/null"])
    expect(found).toMatchObject({ looks: [], lists: [], none: null })
  })

  it("a node_modules that is not in the key of the packages is a folder like others, and so are the notes of the installation", () => {
    const files = ["node_modules/.pnpm-workspace-state-v1.json", "node_modules/.vite/deps/a.js", "packages/p/node_modules/.vite-temp/x", "packages/p/test/node_modules/b.js", "tests/node_modules"]
    expect(read(...files.map((file) => ["r", 0, `/r/tree/${file}`] as const)).looks).toEqual(files)
    expect(read(["r", 0, `/r/tree/node_modules/.vite/vitest/${"a".repeat(40)}/results.json`], ["r", 0, "/r/tree/node_modules/.modules.yaml"], ["s", 0, "/r/tree/node_modules"], ["l", 0, "/r/tree/packages/p/node_modules"])).toMatchObject({ looks: [], lists: [] })
  })

  it("no key: a file that is asked about through /proc", () => {
    for (const file of ["/proc/self/cwd/a.txt", "/proc/12/root/etc/x", "/proc/thread-self/fd/7/x"]) expect(read(["s", 0, file]).none).toBe(`looks at a file through /proc (${file})`)
    expect(read(["r", 0, "/proc/self/fd/7"], ["s", 0, "/proc/self/cwd"], ["r", 0, "/proc/self/task/3/children"]).none).toBeNull()
  })

  it("keeps a path outside the repository, whole", () => {
    expect(read(["r", 0, "/usr/lib/libc.so.6"], ["r", 2, "/etc/none"], ["s", 0, "/opt/leaner"]).looks).toEqual(["/etc/none", "/opt/leaner", "/usr/lib/libc.so.6"])
  })

  it("leaves out the root in the other case, which the compiler asks for, and a folder above the root", () => {
    expect(read(["s", 2, "/R/TREE/A.TS"], ["s", 0, "/r"], ["s", 0, "/r/tree"]).looks).toEqual([])
    expect(read(["s", 2, "/r/treehouse"]).looks).toEqual(["/r/treehouse"])
  })

  it("git: the folder of the worktree and the common one", () => {
    expect(read(["r", 0, "/r/main/.git/config"]).none).toBe("asks git about this repository")
    expect(read(["r", 0, "/r/tree/.git/HEAD"]).none).toBe("asks git about this repository")
    expect(read(["s", 0, "/r/tree/.git"]).none).toBeNull()
  })

  it("a list of the root is a list; a write that failed is a look", () => {
    expect(read(["l", 0, "/r/tree"]).lists).toEqual([""])
    expect(read(["w", 17, "/r/tree/x"], ["d", 17, "/r/tree/y"]).looks).toEqual(["x", "y"])
  })

  it("no key: a line of a kind that the reader does not know, or without the number of an error, whatever else the log says (T-P6-855)", () => {
    const row = (operation: string, error: number | string) => Buffer.from(`r\x000\0/r/tree/a\0\0${operation}\0${error}\0/r/tree/b\0\0`)
    for (const [operation, error] of [["q", 0], ["O", 0], ["", 0], ["rs", 0], ["r", ""], ["r", "x"], ["r", "-1"]] as const) expect(readLog(row(operation, error), { root: "/r/tree" }).none, `${operation} ${error}`).toBe(`has a line in its log that is not understood (${operation} ${error})`)
    for (const operation of "dilrswx") expect(readLog(row(operation, 0), { root: "/r/tree" }).none, operation).toBeNull()
  })

  it("several reasons are all named", () => {
    expect(read(["r", 0, "/proc/stat"], ["n", 0, "family:10"]).none).toBe("connects (family:10); reads how busy the machine is (/proc/stat)")
  })
})

describe("the state of a tree and the keys", () => {
  const record = { file: "tests/a.test.ts", looks: ["tests/a.test.ts", "src/a.ts", "src/none.ts", "src"], lists: ["fixtures", ""] }
  const key = (over = record, shared = "tools") => keyMaker(worktree(root), shared)(over)

  beforeEach(() => {
    put("vitest.config.ts", 'import { rule } from "./scripts/rule.mjs"\nexport const LISTED = [\n  "tests/a.test.ts",\n]\n')
    put("scripts/rule.mjs", "export const rule = 1\n")
    put("tests/a.test.ts", "a\n")
    put("tests/b.test.ts", "b\n")
    put("src/a.ts", "a\n")
    put("fixtures/f.json", "{}\n")
  })

  it.each<readonly [string, () => void]>([
    ["the content of a file", () => put("src/a.ts", "A\n")],
    ["the right to start a file", () => chmodSync(path.join(root, "src/a.ts"), 0o755)],
    ["a file that was not there", () => put("src/none.ts", "")],
    ["a folder where nothing was", () => mkdirSync(path.join(root, "src/none.ts"))],
    ["a file that is gone", () => rmSync(path.join(root, "src/a.ts"))],
    ["a new name in a listed folder", () => put("fixtures/g.json", "{}\n")],
    ["a name less in a listed folder", () => rmSync(path.join(root, "fixtures/f.json"))],
    ["a file that became a folder in a listed folder", () => {
      rmSync(path.join(root, "fixtures/f.json"))
      mkdirSync(path.join(root, "fixtures/f.json"))
    }],
    ["a new name at the root", () => put("new.json", "{}\n")],
    ["the settings of vitest", () => put("vitest.config.ts", 'import { rule } from "./scripts/rule.mjs"\nexport const LISTED = [\n  "tests/a.test.ts",\n]\nexport const x = 1\n')],
    ["what the settings import", () => put("scripts/rule.mjs", "export const rule = 2\n")],
    ["the place of this file in a list of the settings", () => put("vitest.config.ts", 'import { rule } from "./scripts/rule.mjs"\nexport const LISTED = [\n]\n')],
    ["where a link leads", () => {
      rmSync(path.join(root, "src/a.ts"))
      put("src/same.ts", "a\n")
      symlinkSync("same.ts", path.join(root, "src/a.ts"))
    }],
  ])("another key: %s", (_, change) => {
    const before = key()
    change()
    expect(key()).not.toBe(before)
  })

  it.each<readonly [string, () => void]>([
    ["a file that was not looked at", () => put("tests/b.test.ts", "B\n")],
    ["the content of a file in a listed folder", () => put("fixtures/f.json", "[]\n")],
    ["a new file in a folder that was only asked about", () => put("src/b.ts", "b\n")],
    ["another test file in a list of the settings", () => put("vitest.config.ts", 'import { rule } from "./scripts/rule.mjs"\nexport const LISTED = [\n  "tests/a.test.ts",\n  "tests/new.test.ts",\n]\n')],
    ["the folder for temporary files", () => mkdirSync(path.join(root, ".tmp"))],
  ])("the same key: %s", (_, change) => {
    const before = key()
    change()
    expect(key()).toBe(before)
  })

  it("another key: other tools, another test file, one path more", () => {
    expect(new Set([key(), key(record, "other tools"), key({ ...record, file: "tests/b.test.ts" }), key({ ...record, looks: [...record.looks, "x"] }), key({ ...record, lists: ["fixtures"] })]).size).toBe(5)
    // Neither of these two is named in the settings.
    expect(key({ ...record, file: "tests/c.test.ts" })).not.toBe(key({ ...record, file: "tests/d.test.ts" }))
  })

  it("a file that may not be read is not taken for one that is not there", () => {
    put("src/shut.ts", "x\n", 0)
    const tree = worktree(root)
    expect(tree.state("src/shut.ts")).toBe("unreadable EACCES")
    expect(tree.state("src/none.ts")).toBe("-")
  })

  it("a commit has the same states and names as its worktree, and `differences` names what changed", () => {
    symlinkSync("../src/a.ts", path.join(root, "tests/link"))
    symlinkSync("../src/later.ts", path.join(root, "tests/dangling"))
    put("bin/tool", "#!/bin/sh\n", 0o755)
    put("deep/er/x.txt", "x\n")
    put("deep/er/y.txt", "y\n")
    put(".gitignore", ".tmp/\n")
    git("init", "-q")
    git("add", "-A")
    git("commit", "-qm", "1")
    const first = committed(root, "HEAD")
    const now = worktree(root)
    for (const file of ["src/a.ts", "bin/tool", "src", "deep", "deep/er/x.txt", "nope", "src/a.ts/x", "tests/link", "tests/dangling"]) expect(first.state(file), file).toBe(now.state(file))
    for (const folder of ["deep", "deep/er", "src", "tests"]) expect(first.names(folder), folder).toBe(now.names(folder))
    expect(differences(first, now, record)).toEqual(["/"]) // `.git`, which no commit has
    put("src/a.ts", "A\n")
    put("src/none.ts", "n\n")
    put("fixtures/g.json", "g\n")
    put("tests/b.test.ts", "B\n")
    put("vitest.config.ts", "export default 1\n")
    git("add", "-A")
    git("commit", "-qm", "2")
    expect(differences(first, committed(root, "HEAD"), record)).toEqual(["src/a.ts", "src/none.ts", "fixtures/", "settings"])
    expect(differences(first, first, record)).toEqual([])
  })

  it("a folder that another program moved away and back while the run looked has changed; one with a new name in it, or with another time, has not (T-P6-855)", async () => {
    put("a/b/one.txt", "1\n")
    await new Promise((done) => setTimeout(done, 60))
    const startedAt = Date.now()
    const changed = () => changedDuring(root, worktree(root), { looks: ["a/b/one.txt", "gone/one.txt", `${"no name ".repeat(40)}/one.txt`], lists: [], installed: [], seen: new Map([["a/b/one.txt", new Set([true])]]) }, startedAt)
    expect(changed()).toBeUndefined()
    put("a/b/new.txt", "2\n")
    expect(changed()).toBeUndefined()
    // As a program does that marks a folder of the PATH as used.
    utimesSync(path.join(root, "a/b"), new Date(), new Date())
    chmodSync(path.join(root, "a/b"), 0o700)
    expect(changed()).toBeUndefined()
    renameSync(path.join(root, "a"), path.join(root, "away"))
    renameSync(path.join(root, "away"), path.join(root, "a"))
    // The folder in it has a new time too, and now it may be that one.
    expect(["a", "a/b"]).toContain(changed())
  })

  it("a file of a folder that becomes a link with the same content is another folder", () => {
    put("deep/x.txt", "x\n")
    put("y.txt", "x\n")
    const before = worktree(root).names("deep")
    rmSync(path.join(root, "deep/x.txt"))
    symlinkSync("../y.txt", path.join(root, "deep/x.txt"))
    expect(worktree(root).names("deep")).not.toBe(before)
  })

  it("the text of the settings keeps the line of this file, with the name of its list, and no other line of a list", () => {
    const text = 'export const ONE = [\n  // why\n  "tests/a.test.ts",\n  "tests/b.test.ts", // slow\n]\nexport const TWO: string[] = [\n  "tests/a.test.ts"\n]\nconst glob = "tests/**/*.test.ts"\n'
    expect(settingsText(text, "tests/a.test.ts")).toBe('export const ONE = [\nONE tests/a.test.ts\n]\nexport const TWO: string[] = [\nTWO tests/a.test.ts\n]\nconst glob = "tests/**/*.test.ts"\n')
    expect(settingsText(text, "tests/b.test.ts")).toContain("ONE tests/b.test.ts")
    expect(settingsText(text, "tests/c.test.ts")).not.toContain("tests/a.test.ts")
  })

  const LISTS = 'export const ONE = [\n  "tests/a.test.ts",\n]\nconst limit = 30\n'
  it.each<readonly [string, string, string?]>([
    ["above a row", 'export const ONE = [\n  // why b stands here\n  "tests/b.test.ts",\n  "tests/a.test.ts",\n]\nconst limit = 30\n'],
    ["behind characters that take more than one byte", `const text = "é😀"\n// why\n${LISTS}`.replace("// why\n", "// ü😀 why\n"), `const text = "é😀"\n${LISTS}`],
    ["of several lines", `/**\n * What the limit is.\n */\n${LISTS}/* one more,\n\n   with an empty line */\n`],
  ])("a comment line %s concerns no test file", (_, text, without = LISTS) => {
    expect(settingsText(text, "tests/a.test.ts")).toBe(settingsText(without, "tests/a.test.ts"))
  })

  it.each([
    ["a time limit", LISTS, LISTS.replace("30", "31")],
    ["a setup file", `${LISTS}const setupFiles = ["scripts/a.mjs"]\n`, `${LISTS}const setupFiles = ["scripts/b.mjs"]\n`],
    ["an alias", `${LISTS}const alias = { a: "./a.ts" }\n`, `${LISTS}const alias = { a: "./b.ts" }\n`],
    ["code that becomes a comment", LISTS, LISTS.replace("const limit", "// const limit")],
    ["a comment behind code", LISTS, LISTS.replace("= 30", "= 30 // seconds")],
    ["code behind a comment", "/* s */ const limit = 30\n", "/* s */ const limit = 31\n"],
    ["a line of a template that looks like a comment", `${LISTS}const text = \`\n// one\n\`\n`, `${LISTS}const text = \`\n// two\n\`\n`],
    ["such a line between two holes of a template", `${LISTS}const text = \`${"${1}"}\n// one\n${"${`\n// in\n`}"}\`\n`, `${LISTS}const text = \`${"${1}"}\n// two\n${"${`\n// in\n`}"}\`\n`],
    ["such a line of a string of several lines", `${LISTS}const text = "a\\\n// one"\n`, `${LISTS}const text = "a\\\n// two"\n`],
    ["a comment for a tool", LISTS, `// @ts-expect-error the next line\n${LISTS}`],
    ["a comment in a text that does not parse", `${LISTS}const (\n`, `// why\n${LISTS}const (\n`],
    ["code behind an expression that looks like the start of a comment", "if (x) /\\/*a/.test(y)\nconst limit = 30\n// */\n", "if (x) /\\/*a/.test(y)\nconst limit = 31\n// */\n"],
  ])("%s concerns every test file", (_, before, after) => {
    expect(settingsText(after, "tests/a.test.ts")).not.toBe(settingsText(before, "tests/a.test.ts"))
  })

  it.each([
    ["for all projects", (list: string) => `test: { setupFiles: ${list}, projects: [{ test: { name: "unit", include: LISTED, exclude: [] } }] }`],
    ["of one project", (list: string) => `test: { projects: [{ test: { name: "unit", include: LISTED, exclude: [], setupFiles: ${list} } }] }`],
    ["beside the tests", (list: string) => `resolve: { alias: { some: ${list}[0] } }, test: { projects: [] }`],
  ])("the row over our own settings (tests/gates-on-the-repository.test.ts) sees a test file that is named in another setting, %s", async (_, settings) => {
    const given = (name: string, list: string) => {
      const text = `export const LISTED = [\n  "tests/a.test.ts",\n]\nexport default { ${settings(list)} }\n`
      put(`${name}.mjs`, text)
      return [[text], path.join(root, `${name}.mjs`)] as const
    }
    expect(await wronglyLeftOut(...given("wrong", '[\n  "tests/setup.test.ts",\n]'))).toEqual({ dropped: 2, wrong: ['"tests/setup.test.ts"'] })
    expect(await wronglyLeftOut(...given("right", '[\n  "tests/setup.ts",\n]'))).toEqual({ dropped: 1, wrong: [] })
  })
})

describe("the second net and the sources of Lean", () => {
  it("static imports: relative, re-exported, dynamic, by package name, over several lines; not of types only, not a missing file", () => {
    put("packages/one/package.json", '{ "exports": { ".": "./src/index.ts", "./deep": "./src/deep.ts" } }')
    put("packages/one/src/index.ts", 'export * from "./part.ts"\n')
    put("packages/one/src/part.ts", 'import type { T } from "./types.ts"\nimport {\n  a,\n  b,\n} from "./several.ts"\n')
    put("packages/one/src/several.ts", 'await import("./lazy.mjs")\n')
    for (const file of ["packages/one/src/lazy.mjs", "packages/one/src/deep.ts", "packages/one/src/types.ts", "t/side.ts", "t/old.ts", "t/folder/index.ts"]) put(file, "")
    put("t/a.test.ts", 'import { x } from "@ts-lean/one"\nimport "@ts-lean/one/deep"\nimport "./side.ts"\nimport o from "./old.js"\nexport { f } from "./folder"\nimport z from "zod"\nconst text = `import "./missing.ts"`\n')
    expect([...staticImports(worktree(root), "t/a.test.ts")].sort()).toEqual([
      "packages/one/src/deep.ts", "packages/one/src/index.ts", "packages/one/src/lazy.mjs", "packages/one/src/part.ts", "packages/one/src/several.ts", "t/a.test.ts", "t/folder/index.ts", "t/old.ts", "t/side.ts",
    ])
  })

  it("static imports: below an exported type without a semicolon, and by each ending that Vite tries (T-P6-590)", () => {
    put("t/a.test.ts", 'export type A = number\nimport { x } from "./x.ts"\nexport type { A }\nexport { y } from "./y"\nexport type B = { b: 1 }\nexport * from "./z"\nimport "./w.mjs"\nimport "./v"\n')
    for (const file of ["t/x.ts", "t/y.js", "t/y.ts", "t/z/index.mjs", "t/z/index.ts", "t/w.mts", "t/w.ts", "t/v.mts"]) put(file, "")
    expect([...staticImports(worktree(root), "t/a.test.ts")].sort()).toEqual(["t/a.test.ts", "t/v.mts", "t/w.mts", "t/x.ts", "t/y.js", "t/z/index.mjs"])
  })

  it("an `import()` is followed only to a target that the run opened, an `import from` always; without a run each is followed (T-P6-519)", () => {
    put("t/a.test.ts", 'import "./door.ts"\nimport "./both.ts"\n')
    put("t/door.ts", 'if (process.argv[9]) await import("./lazy.ts")\nawait import("./gone.ts")\nawait import("./both.ts")\n')
    put("t/lazy.ts", 'import "./behind.ts"\nawait import("./farther.ts")\n')
    for (const name of ["both", "behind", "farther"]) put(`t/${name}.ts`, "")
    const reached = (opened: Set<string> | null) => [...staticImports(worktree(root), "t/a.test.ts", new Map(), opened)].map((name) => path.basename(name, ".ts")).sort()
    expect(reached(null)).toEqual(["a.test", "behind", "both", "door", "farther", "lazy"])
    expect(reached(new Set())).toEqual(["a.test", "both", "door"])
    expect(reached(new Set(["t/lazy.ts"]))).toEqual(["a.test", "behind", "both", "door", "lazy"])
    // What is imported in both ways, in either order, is loaded always.
    put("t/a.test.ts", 'import "./both.ts"\nawait import("./both.ts")\nawait import("./door.ts")\nimport "./door.ts"\n')
    expect(reached(new Set())).toEqual(["a.test", "both", "door"])
    put("t/a.test.ts", 'import "./door.ts"\nimport "./both.ts"\n')
    // One cache for the lists of many runs: what one of them opened says nothing about another.
    const known = new Map()
    const tree = worktree(root)
    expect(staticImports(tree, "t/a.test.ts", known, new Set(["t/lazy.ts"])).has("t/lazy.ts")).toBe(true)
    expect(staticImports(tree, "t/a.test.ts", known, new Set()).has("t/lazy.ts")).toBe(false)
  })

  it("a file of `.lake/build` is its module and all that imports reach; a program is every Lean source", () => {
    put("lakefile.toml", "")
    put("lean/A.lean", "module\npublic import A.B\nimport Init.Data\n")
    put("lean/A/B.lean", "/- import text -/ import all C\n")
    put("lean/D.lean", "")
    put("proof/C.lean", "")
    const tree = worktree(root)
    const settings = ["lake-manifest.json", "lakefile.lean", "lakefile.toml", "lean-toolchain"]
    expect([...leanSources(tree, ".lake/build/lib/lean/A.olean")!].sort()).toEqual([...settings, "lean/A.lean", "lean/A/B.lean", "lean/C.lean", "proof/A.lean", "proof/A/B.lean", "proof/C.lean"].sort())
    expect([...leanSources(tree, ".lake/build/ir/A/B.c.hash")!]).not.toContain("lean/A.lean")
    expect(leanSources(tree, ".lake/build/bin/tool")).toBeNull()

    put(".lake/build/bin/tool", "")
    put("t/a.test.ts", "")
    const all = completeList(root, tree, "t/a.test.ts", { looks: [".lake/build/bin/tool"], lists: [] })
    expect(all.looks).toEqual([...settings, "lean/A.lean", "lean/A/B.lean", "lean/D.lean", "proof/C.lean", "t/a.test.ts"].sort())
    expect(all.lists).toEqual(["lean", "lean/A", "proof"])
    // A library of the system that is not in the folder of the build is no program of ours.
    expect(completeList(root, tree, "t/a.test.ts", { looks: [".lake/build/lib/libc.so.6"], lists: [] }).looks).toEqual([...settings, ".lake/build/lib/libc.so.6", "t/a.test.ts"].sort())
  })

  it("what is looked for in `.lake/build` and not built is an input: a test can skip without it", () => {
    put("lakefile.toml", "")
    put("lean/A.lean", "")
    put("t/a.test.ts", "")
    const looks = [".lake/build/bin/tool", ".lake/build/lib/lean/A.olean"]
    const listed = () => completeList(root, worktree(root), "t/a.test.ts", { looks, lists: [] }).looks
    expect(listed()).toEqual(expect.arrayContaining(looks))
    for (const file of looks) put(file, "")
    expect(listed()).not.toContain(looks[0])
    expect(listed()).not.toContain(looks[1])
  })
})

describe("records", () => {
  const K = "a".repeat(64)
  const record = { file: "tests/a.test.ts", endedAt: 1000, none: null, key: K, looks: ["x"], lists: [] }
  it("a record is read back until it is old; a changed, damaged or missing one is none; a red result ends it", () => {
    const store = path.join(dir, "store")
    writeRecord(store, record)
    expect(readRecord(store, record.file, 1000 + MAX_AGE_MS)).toMatchObject(record)
    expect(readRecord(store, record.file, 1001 + MAX_AGE_MS)).toBeNull()
    expect(readRecord(store, record.file, 999)).toBeNull()
    expect(readRecord(store, "tests/b.test.ts", 1000)).toBeNull()
    const folder = path.join(store, "tests__a.test.ts")
    expect(readdirSync(folder)).toHaveLength(2)
    for (const [name, from, to] of [[/^\w+\.json$/, '"x"', '"y"'], [/^\w+\.\w+\.json$/, "1000", "1001"]] as const) {
      const place = path.join(folder, readdirSync(folder).find((each) => name.test(each))!)
      writeFileSync(place, readFileSync(place, "utf8").replace(from, to))
      expect(readRecord(store, record.file, 1001)).toBeNull()
      writeRecord(store, record)
      expect(readRecord(store, record.file, 1000)).not.toBeNull()
    }
    dropRecord(store, record.file)
    expect(readRecord(store, record.file, 1000)).toBeNull()
  })

  it.each([
    ["a green run", null, "its record cannot be read, or an input changed that has the same mark"],
    ["a run without a key", "asks git about this repository", "its last run with these inputs had no key: asks git about this repository"],
  ])("the log says first that the whole file is marked, and only then what else is so: %s that began before the mark (T-P6-718, T-P6-737)", (_, none, unmarked) => {
    const store = path.join(dir, "store")
    put("vitest.config.ts", "export default 1\n")
    put("x", "1\n")
    const tree = worktree(root)
    const keyOf = keyMaker(tree, "s")
    const run = { file: "tests/a.test.ts", looks: ["x"], lists: [] }
    const at = Date.now() - 1000
    const written = () => {
      writeRecord(store, { ...run, counts: { passed: 1, failed: 0, skipped: 0 }, commit: "c", root, startedAt: at, endedAt: at, none, self: tree.state(run.file), key: none === null ? keyOf(run) : null, marks: keyOf.marks(run) })
      return whyNoRecord(store, readRecords(store, run.file)[0], keyOf)
    }
    expect(written()).toBe(unmarked)
    dropRecord(store, run.file)
    expect(written()).toBe("a run that did it again has not ended green")
  })

  it("runs of several trees and with several lists keep their records beside each other; each is found by its own tree only", () => {
    const store = path.join(dir, "store")
    put("vitest.config.ts", "export default 1\n")
    put("x", "1\n")
    put("y", "1\n")
    const file = "tests/a.test.ts"
    const now = () => {
      const tree = worktree(root)
      return { tree, keyOf: keyMaker(tree, "s") }
    }
    const keep = (looks: string[], commit: string, endedAt: number, counts: object | undefined = { passed: 1, failed: 0, skipped: 0 }) => {
      const { tree, keyOf } = now()
      writeRecord(store, { file, counts, looks, lists: [], commit, startedAt: endedAt, endedAt, none: null, self: tree.state(file), key: keyOf({ file, looks, lists: [] }) })
    }
    const found = (at = 5) => {
      const { tree, keyOf } = now()
      return lookUp(store, file, tree, keyOf, at)
    }
    expect(found()).toEqual({})
    keep(["x"], "one", 1)
    put("x", "2\n")
    expect(found()).toMatchObject({ known: { commit: "one" } })
    expect(found()).not.toHaveProperty("record")
    keep(["x"], "two", 2)
    keep(["x", "y"], "three", 3)
    expect(readRecords(store, file, 5).map(({ commit }) => commit)).toEqual(["three", "two"])
    expect(found().record).toMatchObject({ commit: "three" })
    put("y", "2\n")
    expect(found().record, "the list without y still holds").toMatchObject({ commit: "two" })
    for (const counts of [{ passed: 1, failed: 0, skipped: 1 }, { passed: 1, failed: 0 }]) {
      keep(["x"], "older tools", 4, counts)
      expect(found(), "a test was skipped, or nobody says").toEqual({ known: expect.objectContaining({ commit: "older tools" }) })
    }
    keep(["x"], "two", 2)
    put("x", "1\n")
    expect(found().record, "a change that is taken back").toMatchObject({ commit: "one" })
    expect(found(MAX_AGE_MS + 2)).not.toHaveProperty("record")
    // A whole record under the name of another key is not a record of that key.
    const folder = path.join(store, readdirSync(store)[0]!)
    const mine = readdirSync(folder).find((name) => name.endsWith(`.${now().keyOf({ file, looks: ["x"], lists: [] })}.json`))!
    put("x", "3\n")
    const other = now().keyOf({ file, looks: ["x"], lists: [] })
    writeFileSync(path.join(folder, mine.replace(/[^.]+\.json$/, `${other}.json`)), readFileSync(path.join(folder, mine)))
    expect(found()).not.toHaveProperty("record")
  })

  it("the newest lists come first, and only so many of them are looked at", () => {
    const store = path.join(dir, "store")
    for (const endedAt of [7, 3, 14, 1, 9, 12, 5, 2, 10, 4, 13, 8, 6, 11]) writeRecord(store, { ...record, endedAt, looks: [`x${endedAt}`] })
    expect(readRecords(store, record.file, 20).map(({ endedAt }) => endedAt)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3])
  })

  it("why there is no key holds until the test file changes, and hides no green record", () => {
    const store = path.join(dir, "store")
    put("vitest.config.ts", "export default 1\n")
    put("tests/a.test.ts", "a\n")
    put("x", "1\n")
    const file = "tests/a.test.ts"
    const found = () => {
      const tree = worktree(root)
      return lookUp(store, file, tree, keyMaker(tree, "s"), 5)
    }
    writeRecord(store, { file, looks: [file], lists: [], endedAt: 1, none: "asks git", self: worktree(root).state(file), key: null })
    put("x", "2\n")
    expect(found().none).toBe("asks git")
    put(file, "b\n")
    expect(found().none).toBeUndefined()
    writeRecord(store, { file, looks: [file, "x"], lists: [], counts: { passed: 1, failed: 0, skipped: 0 }, startedAt: 1, endedAt: 1, none: null, self: "", key: keyMaker(worktree(root), "s")({ file, looks: [file, "x"], lists: [] }) })
    writeRecord(store, { file, looks: [file], lists: [], endedAt: 3, none: "asks git", self: worktree(root).state(file), key: null })
    expect(found().record).toMatchObject({ endedAt: 1 })
  })

  it("what is too old is removed, the files of the first form of the store too; nothing else is", () => {
    const store = path.join(dir, "store")
    writeRecord(store, record)
    for (const name of ["tests__b.test.ts.json", "OFF", "trace-1"]) writeFileSync(path.join(store, name), "")
    pruneRecords(store)
    expect(readdirSync(store).sort()).toEqual(["OFF", "tests__a.test.ts", "tests__b.test.ts.json", "trace-1"])
    pruneRecords(store, Date.now() + MAX_AGE_MS + 60_000)
    expect(readdirSync(store).sort()).toEqual(["OFF", "tests__a.test.ts", "trace-1"])
    expect(readdirSync(path.join(store, "tests__a.test.ts"))).toEqual([])
    pruneRecords(path.join(dir, "none"))
  })

  it("of the outputs of red runs the old ones are removed, and the oldest above the number; a new one removes none (T-P6-603)", () => {
    const store = path.join(dir, "store")
    const keep = (at: number, over: { output?: string; limit?: number } = {}) =>
      keepRedOutput(store, { file: "tests/a.test.ts", commit: null, startedAt: at, ms: 1, loads: [], output: "x", ...over }).replace("its output is in ", "")
    const HEAD = "tests/a.test.ts, red alone after 1 ms\ncommit: none\nload of the machine during the run: not known\nend of the run: not known\n\n"
    const start = Date.now() - 1_000_000
    const places = Array.from({ length: MAX_RED_OUTPUTS + 2 }, (_, i) => {
      const place = keep(start + i * 1000)
      utimesSync(place, (start + i * 1000) / 1000, (start + i * 1000) / 1000)
      return place
    })
    const kept = () => readdirSync(redOutputsOf(store)).sort()
    expect(kept()).toEqual(places.map((place) => path.basename(place)))
    for (const place of places.slice(0, 1)) expect(readFileSync(place, "utf8")).toBe(`${HEAD}x`)
    expect(keep(start), "never written over").toMatch(/^its output is not kept \(EEXIST: /)
    expect([redOutputsOf(store), ...places].map((place) => statSync(place).mode & 0o777), "a test may print anything").toEqual([0o700, ...places.map(() => 0o600)])
    pruneRecords(store)
    expect(kept()).toEqual(places.slice(2).map((place) => path.basename(place)))
    pruneRecords(store, start + 5000 + MAX_AGE_MS + 1)
    expect(kept()).toEqual(places.slice(6).map((place) => path.basename(place)))
    // All together: the newest that fit.
    pruneRecords(store, start, 3 * (HEAD.length + 1) + 5)
    expect(kept()).toEqual(places.slice(-3).map((place) => path.basename(place)))
    // One output: its beginning and its end.
    expect(readFileSync(keep(1, { output: "abcdefghij", limit: 10 }), "utf8")).toBe(`${HEAD}abcdefghij`)
    expect(readFileSync(keep(2, { output: "abcdefghijk", limit: 10 }), "utf8")).toBe(`${HEAD}abcde\n\n[1 bytes are left out here]\n\nghijk`)
  })

  it("nothing is too old because the clock of the process is not that of the files (T-P6-624)", () => {
    const store = path.join(dir, "store")
    writeRecord(store, record)
    const kept = readdirSync(path.join(store, "tests__a.test.ts"))
    const now = Date.now()
    const clock = vi.spyOn(Date, "now")
    try {
      for (const ahead of [2 * MAX_AGE_MS, -2 * MAX_AGE_MS]) {
        clock.mockReturnValue(now + ahead)
        pruneRecords(store)
        expect(readdirSync(path.join(store, "tests__a.test.ts"))).toEqual(kept)
        expect(readdirSync(store)).toEqual(["tests__a.test.ts"])
      }
    } finally {
      clock.mockRestore()
    }
  })

  it("a run gets the variables of the list and no others, and of the PATH the folders with programs and that of the session's guard (T-P6-737)", () => {
    const own = { HOME: "/h", LANG: "C", LC_TIME: "C", TSL_LEAN_PROBE: "skip", TSL_CHECK_JOBS: "3", NODE_OPTIONS: "--x", NVM_DIR: "/n", TSL_VITEST_SERIAL: "0" }
    const started = { MERGE: "--merge", TSL_NEW: "x", XDG_DATA_DIRS: "/d", TSL_CHECK_PROFILE: "ci", TSL_CHECK_TRACKERS: "1", TSL_CHECK_FRESH: "", TSL_CHECK_SLOT_HELD: "1", TSL_HEAVY_TOKEN: "t", TSL_RUN_MARK: "1-a:tests/a.test.ts", TSL_VITEST_WORKERS: "8", TSL_VITEST_SPAWN_WORKERS: "2", npm_config_user_agent: "pnpm", npm_lifecycle_event: "check", INIT_CWD: "/", NODE_PATH: "/n", NODE: "/node", PNPM_SCRIPT_SRC_DIR: "/r", COREPACK_ROOT: "/c", NO_COLOR: "1", PWD: "/r", TMPDIR: "/t", CLAUDE_CODE_SESSION_ID: "s", SHLVL: "3", XDG_RUNTIME_DIR: "/run", GONE: undefined }
    expect(runEnvironment({ ...own, ...started, PATH: "/r/node_modules/.bin:./node_modules/.bin:/n/npm/node_modules/@npmcli/run-script/lib/node-gyp-bin:/h/.claude/rm-guard/1f:/h/.other/bin:/usr/bin:/bin:/usr/bin" })).toEqual({ ...own, PATH: "/h/.claude/rm-guard/1f:/usr/bin:/bin" })
    // Without it `rm` has no guard, so it is found in each way to write its folder, and handed on as it was written.
    for (const guard of ["/h/.claude/rm-guard/1f/", "/h/.claude/rm-guard//1f", "/h/.claude/./rm-guard/1f//"]) expect(runEnvironment({ PATH: `${guard}:/usr/bin` })).toEqual({ PATH: `${guard}:/usr/bin` })
  })

  it("no records on CI and where the mutation runs are local", () => {
    expect(recordDirectory({ GITHUB_ACTIONS: "true" })).toBeNull()
    expect(recordDirectory({ TSL_CHECK_PROFILE: "local" })).toBeNull()
    expect(recordDirectory({ TSL_CHECK_PROFILE: "ci", XDG_CACHE_HOME: "/c" })).toBe("/c/tslean/test-record")
    expect(recordDirectory({ XDG_CACHE_HOME: "relative" })).toBe(path.join(os.homedir(), ".cache/tslean/test-record"))
  })

  it("a compiler of unknown content gives no key at all", () => {
    expect(() => sharedPart(root, { TSL_LAKE: "/x/lake" })).toThrow("TSL_LAKE")
    expect(() => sharedPart(root, {})).toThrow("no packages are installed")
  })
})

describe("the judgement", () => {
  it("reads the test files of a check: the colours, the red ones, and only the first run of a file", () => {
    const text = " \u001b[32m✓\u001b[39m |unit| tests/a.test.ts (3 tests) 12\u001b[2mms\u001b[22m\n ❯ |spawning| packages/p/test/b.test.ts (10 tests | 1 failed) 91ms\n ✓ |spawning| packages/p/test/b.test.ts (10 tests) 5ms\n     ✓ a name 646ms\n ✓ |unit| tests/c.test.ts (1 test | 1 skipped)\n"
    expect(Object.fromEntries(readCheckLog(text))).toEqual({ "tests/a.test.ts": { red: false, ms: 12 }, "packages/p/test/b.test.ts": { red: true, ms: 91 }, "tests/c.test.ts": { red: false, ms: 0 } })
    const again = " ❯ |unit| tests/a.test.ts (3 tests | 1 failed) 12ms\n ❯ |unit| tests/b.test.ts (3 tests | 1 failed) 12ms\n  tests/a.test.ts: LOAD FLAKE\n  tests/b.test.ts: STAYS RED: it fails alone too\n"
    expect(Object.fromEntries(readCheckLog(again))).toEqual({ "tests/a.test.ts": { red: false, ms: 12 }, "tests/b.test.ts": { red: true, ms: 12 } })
  })

  it("a file is skipped when it has a key and nothing on its list changed; skipped and red is wrong", () => {
    put("vitest.config.ts", "")
    put("a", "1")
    put("b", "1")
    git("init", "-q")
    git("add", "-A")
    git("commit", "-qm", "1")
    const before = committed(root, "HEAD")
    put("a", "2")
    git("commit", "-qam", "2")
    const after = committed(root, "HEAD")
    const of = (file: string, looks: string[], none: string | null = null) => [file, { file, looks, lists: [], none }] as const
    const records = new Map([of("reads a", ["a"]), of("reads b", ["b"]), of("asks git", ["b"], "asks git"), of("red and skipped", ["b"]), of("red and ran", ["a"])])
    const run = new Map([...records.keys(), "never measured"].map((file) => [file, { red: file.startsWith("red"), ms: 1 }]))
    const { skipped, ran, wrong } = judge(before, after, records, run)
    expect(skipped.map(({ file }) => file)).toEqual(["reads b", "red and skipped"])
    expect(ran.map(({ file, why }) => [file, why])).toEqual([["reads a", ["a"]], ["asks git", ["asks git"]], ["red and ran", ["a"]], ["never measured", ["no record"]]])
    expect(wrong.map(({ file }) => file)).toEqual(["red and skipped"])
  })
})

describe.runIf(linux)("whole measurements in a small repository", () => {
  const settings = { isolate: false, pool: "forks", testTimeout: 30_000 }

  it("a pattern that names one file, one that names none, and one that leaves files out", async () => {
    for (const name of ["a", "b", "c", "slow.b"]) put(`tests/${name}.test.ts`, "")
    put("vitest.config.ts", 'const of = (name, include, exclude) => ({ test: { name, include, exclude } })\nexport default { test: { projects: [of("one", ["tests/a.test.ts", "tests/gone.test.ts"], []), of("rest", ["tests/*.test.ts"], ["tests/a.test.ts", "tests/slow.*"])] } }\n')
    expect([...(await testFiles(root))].map(([file, { project }]) => [file, project])).toEqual([["tests/a.test.ts", "one"], ["tests/b.test.ts", "rest"], ["tests/c.test.ts", "rest"], ["tests/reads.test.ts", "rest"]])
  })

  /** The test file has just been written: later than one clock tick before the run is a change during it. */
  const measured = async (file: string, by = tracer, more: Partial<Parameters<typeof measure>[0]> = {}) => {
    await new Promise((resolve) => setTimeout(resolve, 40))
    return measure({ root, file, settings, shared: "tools", tracer: by, ...more })
  }
  /** The record of a run that was green; a red one ends the test with its output. */
  const green = (record: Awaited<ReturnType<typeof measure>>) => {
    if ("red" in record) throw new Error(`${record.file} was red: ${record.red}`)
    return record
  }
  const recorded = async (file: string) => green(await measured(file))
  const test = (name: string, body: string, head = "") => put(`tests/${name}.test.ts`, `import { execFileSync } from "node:child_process"\nimport fs from "node:fs"\nimport { expect, it } from "vitest"\n${head}\nit("t", () => {\n${body}\n})\n`)

  beforeEach(() => {
    symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"))
    put("package.json", '{ "type": "module" }\n')
    put("vitest.config.ts", 'export default { test: { isolate: false, pool: "forks", projects: [{ test: { name: "unit", include: ["tests/*.test.ts"], exclude: [], testTimeout: 30000 } }] } }\n')
    put("data/in.txt", "7\n")
    put("data/other.txt", "8\n")
    put("src/a.ts", 'import { b } from "./b.ts"\nexport const a = b\n')
    put("src/b.ts", "export const b = 7\n")
    put(".gitignore", "node_modules\n.tmp/\n")
    test("reads", '  expect(execFileSync("cat", ["data/in.txt"], { encoding: "utf8" })).toBe(`${a}\\n`)', 'import { a } from "../src/a.ts"')
    git("init", "-q")
    git("add", "-A")
    git("commit", "-qm", "1")
  })

  it("a red run says what it read, and nothing where that is not known: the log is not whole, or a list cannot be made (T-P6-638)", async () => {
    put("data/in.txt", "8\n")
    const red = { red: expect.stringContaining("expected '8\\n' to be '7\\n'") }
    expect(await measured("tests/reads.test.ts")).toMatchObject({ ...red, read: { looks: expect.arrayContaining(["data/in.txt", "src/a.ts", "src/b.ts"]) } })
    const cut = path.join(dir, "cut")
    writeFileSync(cut, `#!/bin/sh\n'${tracer}' "$@"\nstatus=$?\nprintf 'x\\0' >> "$5"\nexit $status\n`, { mode: 0o755 })
    const broken = await measured("tests/reads.test.ts", cut)
    expect(broken).toMatchObject(red)
    expect(broken).not.toHaveProperty("read")
    // The text of the test is read for its imports, and there this one cannot be followed.
    put("packages/zz/package.json", "not JSON")
    test("reads", '  if (Date.now() < 0) void import("@ts-lean/zz")\n  expect(fs.readFileSync("data/in.txt", "utf8")).toBe("7\\n")')
    const unknown = await measured("tests/reads.test.ts")
    expect(unknown).toMatchObject(red)
    expect(unknown).not.toHaveProperty("read")
  })

  it("a red run over a build that is not that of its sources has no list: the next build changes what it read, and no source", async () => {
    put(".lake/build/lib/lean/Gone.olean", "old")
    test("reads", '  expect(fs.readFileSync(".lake/build/lib/lean/Gone.olean", "utf8")).toBe("new")')
    const old = await measured("tests/reads.test.ts")
    expect(old).toMatchObject({ red: expect.stringContaining("expected 'old' to be 'new'") })
    expect(old).not.toHaveProperty("read")
  })

  it.each([["alone", (): null => null], ["under the tracer", () => tracer]] as const)("a test that never ends is ended at the limit, or when the check is stopped, with the worker that runs it: %s", async (_, traced) => {
    test("hangs", '  fs.writeFileSync("../worker.pid", String(process.pid))\n  for (;;) {}')
    const pid = path.join(root, "../worker.pid")
    const ends = async (run: Promise<{ green: boolean }>): Promise<boolean> => {
      expect(await run).toMatchObject({ green: false })
      if (!existsSync(pid)) return false
      const worker = Number(readFileSync(pid, "utf8"))
      expect(worker).not.toBe(process.pid)
      // The kernel needs a moment behind the signal.
      try {
        await vi.waitFor(() => expect(existsSync(`/proc/${worker}/exe`)).toBe(false), 10_000)
      } finally {
        rmSync(pid)
        // It is this one, still in the folder of this test: a red row leaves no endless loop behind.
        if (existsSync(`/proc/${worker}/exe`) && realpathSync(`/proc/${worker}/cwd`) === root) process.kill(worker, "SIGKILL")
      }
      return true
    }
    const alone = (how: object) => runAlone({ root, file: "tests/hangs.test.ts", settings, tracer: traced(), ...how })
    // On a busy machine the test may not have begun at a short limit: that says nothing, and the next one is longer.
    let shown = false
    for (const limitMs of [3000, 12_000, 60_000]) {
      shown = await ends(alone({ limitMs }))
      if (shown) break
    }
    expect(shown).toBe(true)
    const stop = new AbortController()
    const run = alone({ signal: stop.signal })
    await vi.waitFor(() => expect(existsSync(pid) && readFileSync(pid, "utf8")).toBeTruthy(), 60_000)
    stop.abort()
    expect(await ends(run)).toBe(true)
  }, 180_000)

  it.each([["has ended", ""], ["hangs", "  for (;;) {}"]])("a program that left the run and holds its output open keeps nobody waiting past the limit, and the run is red: the run %s", async (_, body) => {
    const left = path.join(root, "../left.pid")
    test("one", `  fs.writeFileSync("../began", "")\n${body}`)
    // As a program does that a test starts beside vitest: in a session of its own, with the output of the run. Without the mark nobody finds it.
    const wrap = ["sh", "-c", 'env -u TSL_RUN_MARK setsid sh -c "echo \\$\\$ >> ../left.pid; exec sleep 91" & exec "$@"', "sh"]
    try {
      for (const limitMs of [6000, 20_000, 60_000]) {
        const from = performance.now()
        const run = await runAlone({ root, file: "tests/one.test.ts", settings, limitMs, wrap })
        expect(performance.now() - from).toBeGreaterThan(limitMs - 100)
        expect(performance.now() - from).toBeLessThan(limitMs + 15_000)
        expect(run.green).toBe(false)
        // At a short limit a busy machine may not have come to the test, or to the end of the run: that says nothing.
        if (body === "" ? run.counts?.passed === 1 : existsSync(path.join(root, "../began"))) return
      }
      expect.fail("the run never came so far")
    } finally {
      for (const pid of readFileSync(left, "utf8").trim().split("\n").map(Number)) {
        if (existsSync(`/proc/${pid}/cwd`) && realpathSync(`/proc/${pid}/cwd`) === root) process.kill(pid, "SIGKILL")
      }
    }
  }, 180_000)

  it("such a program with the mark of the run is ended long before the limit, and named", async () => {
    test("one", "")
    const wrap = ["sh", "-c", 'setsid sh -c "exec sleep 92" & exec "$@"', "sh"]
    const run = await runAlone({ root, file: "tests/one.test.ts", settings, limitMs: 600_000, wrap })
    expect(run).toMatchObject({ green: false, counts: { passed: 1 }, spent: expect.stringMatching(/^tests\/one\.test\.ts LEFT ALIVE 1 process, ended now[^]* s old: sleep 92$/) })
  }, 80_000)

  it("the test, what it imports and what its child process reads are on the list, and nothing else of the repository's code", async () => {
    const temporary = path.join(dir, "temporary")
    mkdirSync(temporary)
    vi.stubEnv("TMPDIR", temporary)
    const record = await recorded("tests/reads.test.ts").finally(() => vi.unstubAllEnvs())
    expect(record).toMatchObject({ none: null, counts: { passed: 1, failed: 0 } })
    expect(record.looks).toEqual(expect.arrayContaining(["tests/reads.test.ts", "src/a.ts", "src/b.ts", "data/in.txt"]))
    expect(record.looks).not.toContain("data/other.txt")
    expect(record.lists.filter((name: string) => !name.startsWith("/"))).toEqual([])
    expect(record.key).toBe(keyMaker(worktree(root), "tools")(record))
    // The folder of the measurement is gone.
    expect(readdirSync(temporary)).toEqual([])
  })

  it("an import() that did not happen is no input, nor what is behind it; one that happened is, also in one test only or in a child process; so are what decides and a target that is not there (T-P6-519)", async () => {
    put("data/which.txt", "none\n")
    put("src/door.ts", 'import fs from "node:fs"\nexport const open = async () => {\n  const which = fs.readFileSync("data/which.txt", "utf8").trim()\n  if (which === "lazy") return (await import("./lazy.ts")).a\n  if (which === "gone") return import("./gone.ts").then(() => 1, () => 0)\n  return -1\n}\n')
    put("src/lazy.ts", 'export { a } from "./a.ts"\n')
    put("src/child.mjs", 'if (process.argv[2]) await import("./helper.mjs")\n')
    put("src/helper.mjs", 'import "./deep.mjs"\n')
    put("src/deep.mjs", "export {}\n")
    test("lazy", '  expect(1).toBe(1)\n})\nit("the only one that opens it", async () => {\n  expect(await open()).toBeTypeOf("number")', 'import { open } from "../src/door.ts"')
    for (const [name, argument] of [["child", ', "1"'], ["idle", ""]] as const) test(name, `  execFileSync(process.execPath, ["src/child.mjs"${argument}])`, 'if (process.env.NEVER === "set") await import("../src/child.mjs")')
    git("add", "-A")
    git("commit", "-qm", "lazy")
    const own = (record: { looks: string[] }) => record.looks.filter((name) => name.startsWith("src/"))
    const counts = (record: Awaited<ReturnType<typeof recorded>>) => keyMaker(worktree(root), "tools")(record) === record.key

    const closed = await recorded("tests/lazy.test.ts")
    expect(closed).toMatchObject({ none: null, counts: { passed: 2 } })
    expect(closed.looks).toEqual(expect.arrayContaining(["src/door.ts", "data/which.txt"]))
    expect(own(closed)).not.toContain("src/a.ts")
    expect(own(closed)).not.toContain("src/b.ts")

    // What decides is on the list: its change asks for a run, and the list of that run has the module.
    put("src/b.ts", "export const b = 8\n")
    expect(counts(closed)).toBe(true)
    put("data/which.txt", "lazy\n")
    expect(counts(closed)).toBe(false)
    expect(own(await recorded("tests/lazy.test.ts"))).toEqual(expect.arrayContaining(["src/a.ts", "src/b.ts", "src/lazy.ts"]))

    put("data/which.txt", "gone\n")
    const gone = await recorded("tests/lazy.test.ts")
    expect(counts(gone)).toBe(true)
    put("src/gone.ts", "export {}\n")
    expect(counts(gone)).toBe(false)

    expect(own(await recorded("tests/child.test.ts"))).toEqual(expect.arrayContaining(["src/child.mjs", "src/helper.mjs", "src/deep.mjs"]))
    const idle = own(await recorded("tests/idle.test.ts"))
    expect(idle).toContain("src/child.mjs")
    expect(idle).not.toContain("src/helper.mjs")
    expect(idle).not.toContain("src/deep.mjs")
  })

  it("a red test file, one without a test, and one that fails outside a test have no record", async () => {
    test("red", "  expect(1).toBe(2)")
    put("tests/empty.test.ts", 'import { it } from "vitest"\nit.skip("s", () => {})\n')
    test("late", "  setTimeout(() => { throw new Error('late') }, 0)\n  return new Promise((done) => setTimeout(done, 50))")
    for (const name of ["red", "empty", "late"]) expect(await measured(`tests/${name}.test.ts`), name).toHaveProperty("red")
  })

  /** The pid that a test wrote down. */
  const pidIn = (name: string) => Number(readFileSync(path.join(root, "data", name), "utf8"))
  /** The kernel needs a few milliseconds behind the signal. */
  const isGone = (pid: number) => vi.waitFor(() => expect(existsSync(`/proc/${pid}/exe`)).toBe(false), 10_000)
  const LEAVES = (name: string, how: string) => `  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], ${how})\n  child.unref()\n  fs.writeFileSync("data/${name}", String(child.pid))`
  const SPAWN = 'import { spawn } from "node:child_process"'

  it.each([
    ["traced", true, '{ stdio: "ignore", detached: true }'],
    ["traced, and it holds the output", true, '{ stdio: "inherit" }'],
    ["without the tracer", false, '{ stdio: "ignore", detached: true }'],
    ["without the tracer, and it holds the output", false, '{ stdio: "inherit" }'],
  ])("a process that a green test leaves alive: the run ends it, is red, and names it (T-P6-452): %s", async (_, traced, how) => {
    test("leaves", LEAVES("pid", how), SPAWN)
    const file = "tests/leaves.test.ts"
    // A run that waits for the process, or for its output, comes to this limit and says so in place of the process.
    const run = traced ? await measured(file, tracer, { limitMs: 60_000 }) : await runAlone({ root, file, settings, limitMs: 60_000 })
    expect(run).toMatchObject({ spent: expect.stringMatching(/^tests\/leaves\.test\.ts LEFT ALIVE 1 process, ended now/) })
    expect("red" in run ? run.red : "output" in run ? run.output : "").toMatch(new RegExp(`pid ${pidIn("pid")}, \\d+ s old: \\S*node\\S* -e setInterval`))
    expect(run).not.toHaveProperty("key")
    await isGone(pidIn("pid"))
  }, 150_000)

  it("a run that left a process alive is not made again under the right date: a second one that leaves none would be green (T-P6-452)", async () => {
    test("first-only", `  if (fs.existsSync("data/been")) return\n  fs.writeFileSync("data/been", "")\n${LEAVES("first", '{ stdio: "ignore", detached: true }')}`, SPAWN)
    expect(await measured("tests/first-only.test.ts")).toMatchObject({ spent: expect.stringContaining("LEFT ALIVE 1 process") })
    await isGone(pidIn("first"))
  })

  // The superuser may empty every folder.
  it.skipIf(process.getuid?.() === 0).each([["traced", true], ["without the tracer", false]])("a temporary folder that cannot be removed is the red of its file, and no error of the check: %s", async (_, traced) => {
    const before = readdirSync(os.tmpdir()).filter((name) => name.startsWith(`${MEASURE}${process.pid}-`))
    test("locks", '  const locked = path.join(tmpdir(), "outer/locked")\n  fs.mkdirSync(path.join(locked, "in"), { recursive: true })\n  fs.chmodSync(path.join(locked, "in"), 0o000)\n  fs.chmodSync(locked, 0o500)', 'import path from "node:path"\nimport { tmpdir } from "node:os"')
    const file = "tests/locks.test.ts"
    const run = traced ? await measured(file) : await runAlone({ root, file, settings })
    expect(run).toMatchObject({ spent: expect.stringMatching(/^tests\/locks\.test\.ts left a temporary folder that cannot be removed: EACCES/), counts: { passed: 1 } })
    expect("red" in run ? run.red : "output" in run ? run.output : "").toContain("cannot be removed")
    expect(run).not.toHaveProperty("key")
    expect(readdirSync(os.tmpdir()).filter((name) => name.startsWith(`${MEASURE}${process.pid}-`))).toEqual(before)
  })

  it.skipIf(process.getuid?.() === 0)("the next check removes a locked folder that a killed one left", () => {
    const place = path.join(root, "runs")
    const inner = path.join(place, `${MEASURE}999999999-abcdef/t/locked`)
    mkdirSync(path.join(inner, "in"), { recursive: true })
    chmodSync(inner, 0o500)
    pruneRuns(place)
    expect(readdirSync(place)).toEqual([])
  })

  it("what a stopped run leaves alive gets no time to end by itself: nobody waits for it", async () => {
    // It has no living parent and a session of its own, so only the mark finds it. It would end by itself 4 s after the test, within the time a good run gives.
    const script = 'echo $$ > data/orphan; while kill -0 "$1"; do sleep 0.05; done; sleep 4; : > data/by-itself'
    test("stopped", `  execFileSync("sh", ["-c", 'setsid sh -c "$1" sh "$2" > /dev/null 2>&1 & exit 0', "sh", ${JSON.stringify(script)}, String(process.pid)])\n  for (;;) {}`)
    const stop = new AbortController()
    const run = runAlone({ root, file: "tests/stopped.test.ts", settings, signal: stop.signal })
    await vi.waitFor(() => expect(existsSync(path.join(root, "data/orphan")) && pidIn("orphan")).toBeGreaterThan(0), 60_000)
    stop.abort()
    expect(await run).toMatchObject({ green: false })
    await isGone(pidIn("orphan"))
    expect(existsSync(path.join(root, "data/by-itself"))).toBe(false)
  })

  it("a process that ends soon after the tests is no fault", async () => {
    test("soon", `  spawn("sleep", ["1"], { stdio: "ignore", detached: true }).unref()\n  expect(1).toBe(1)`, SPAWN)
    expect(await measured("tests/soon.test.ts")).toMatchObject({ none: null, counts: { passed: 1 } })
  })

  it.each([["green", "", true], ["red", "expect(i).toBe(-1)", false]])("a run whose caller is late to read hands over all its lines, and its totals last: one that is %s (T-P6-714)", async (_, wrong, green) => {
    // Vitest prints a line for each slow test at the end of the file. The socket to the caller holds about 170 of them.
    put("tests/many.test.ts", `import fs from "node:fs"\nimport { afterAll, expect, it } from "vitest"
for (let i = 0; i < 600; i++) it("a test with a name of the usual length, number " + i, async () => {
  await new Promise((done) => setTimeout(done, 2))
  if (i === 7) { ${wrong} }
})
afterAll(() => fs.writeFileSync("data/ended", ""))\n`)
    const running = runAlone({ root, file: "tests/many.test.ts", settings: { ...settings, slowTestThreshold: 0 } })
    // This process reads nothing before the tests have ended, and for a while after that.
    const wait = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
    await new Promise((done) => setTimeout(done, 100))
    for (const end = Date.now() + 60_000; !existsSync(path.join(root, "data/ended")) && Date.now() < end; ) wait(50)
    wait(4000)
    const run = await running
    expect(run).toMatchObject({ green, counts: green ? { passed: 600, failed: 0 } : { passed: 599, failed: 1 } })
    expect(run.output.match(/number \d+/g)!.length).toBeGreaterThanOrEqual(600)
  }, 150_000)

  it("a file that takes longer than its limit is ended with all it started, and named", async () => {
    test("hangs", `${LEAVES("hung", '{ stdio: "ignore" }')}\n  execFileSync("sleep", ["600"])`, SPAWN)
    // On a busy machine the first limits can pass before the test has begun.
    for (const limitMs of [4000, 12_000, 40_000]) {
      const run = await runAlone({ root, file: "tests/hangs.test.ts", settings, tracer, limitMs })
      expect(run).toMatchObject({ green: false, spent: expect.stringContaining("tests/hangs.test.ts was ended after") })
      if (existsSync(path.join(root, "data/hung"))) break
    }
    await isGone(pidIn("hung"))
  })

  it("the limit is far beyond what a file took: half an hour at least, ten times the longest", () => {
    expect([undefined, 3000, 60_000, 411_000].map((ms) => limitOf(ms) / 60_000)).toEqual([30, 30, 30, 68.5])
  })

  it("a process that is left without its first thread is ended and named too", () => {
    const source = path.join(root, "first.c")
    writeFileSync(source, "#include <pthread.h>\n#include <unistd.h>\nstatic void *stay(void *x) { for (;;) sleep(1); return x; }\nint main(void) { pthread_t t; if (fork()) return 0; pthread_create(&t, 0, stay, 0); pthread_exit(0); }\n")
    outputOf("cc", ["-pthread", "-o", path.join(root, "first"), source])
    const log = path.join(root, "first.log")
    expect(runCommand(tracer, ["-g", "1000", log, path.join(root, "first")]).code).toBe(124)
    expect(readLeft(`${log}.left`).left).toHaveLength(1)
  })

  it("one that has ended by itself, and that the tracer has not collected yet when the time of grace is over, was not left alive", async () => {
    const log = path.join(root, "late.log")
    const at = (name: string) => path.join(root, name)
    for (const name of ["one", "two"]) outputOf("mkfifo", [at(`${name}.fifo`)])
    // Each opens its pipe while the tracer runs, and then waits in a call that needs no tracer.
    const waits = (name: string) => `setsid sh -c 'exec 3<>${at(name)}.fifo; echo $$ > ${at(name)}.pid; read x <&3' &`
    const child = spawn(tracer, ["-g", "5000", log, "sh", "-c", `${waits("one")} ${waits("two")} echo $$ > ${at("first.pid")}; exit 0`], { stdio: "ignore" })
    const ended = new Promise((resolve) => child.on("exit", resolve))
    try {
      const pid = (name: string) => (existsSync(at(`${name}.pid`)) && Number(readFileSync(at(`${name}.pid`), "utf8"))) || 0
      const state = (of: number) => (existsSync(`/proc/${of}/stat`) ? readFileSync(`/proc/${of}/stat`, "utf8").replace(/^.*\) /, "")[0] : "gone")
      await vi.waitFor(() => expect([pid("one") > 0, pid("two") > 0, pid("first") > 0 && state(pid("first"))]).toEqual([true, true, "gone"]), { timeout: 10_000, interval: 10 })
      child.kill("SIGSTOP")
      await vi.waitFor(() => expect(state(child.pid!)).toBe("T"), { timeout: 10_000, interval: 5 })
      // Open for reading too: without a reader a pipe that is opened for writing alone would hold this process for good.
      for (const name of ["one", "two"]) appendFileSync(at(`${name}.fifo`), "go\n", { flag: "a+" })
      await vi.waitFor(() => expect([state(pid("one")), state(pid("two"))]).toEqual(["Z", "Z"]), 10_000)
      await new Promise((resolve) => setTimeout(resolve, 5200))
      child.kill("SIGCONT")
      expect(await ended).toBe(0)
      expect(readLeft(`${log}.left`).left).toEqual([])
    } finally {
      child.kill("SIGKILL") // what it traces ends with it
    }
  }, 60_000)

  it("what is ended is what the tracer traces, and no process beside it", async () => {
    const beside = spawn("sleep", ["600"], { stdio: "ignore", detached: true })
    const log = path.join(root, "beside.log")
    try {
      expect(runCommand(tracer, ["-g", "300", log, "sh", "-c", "setsid sleep 601 & exit 0"]).code).toBe(124)
      expect(readLeft(`${log}.left`).left).toMatchObject([{ command: "sleep 601" }])
      await new Promise((resolve) => setTimeout(resolve, 200)) // runCommand holds this process up, and the kernel needs a moment behind a signal
      expect(existsSync(`/proc/${beside.pid}`) && beside.exitCode === null && beside.signalCode === null).toBe(true)
      expect(readFileSync(`/proc/${beside.pid}/stat`, "utf8")).toMatch(/^\d+ \(sleep\) [SR]/)
    } finally {
      beside.kill("SIGKILL")
    }
  })

  it.each([
    ["the date", "  expect(new Date().getTime()).toBeLessThan(Date.UTC(2028, 0, 1))", FIRST_RED],
    ["the date, in a program it starts", '  expect(Number(execFileSync(process.execPath, ["-p", "Date.now()"], { encoding: "utf8" }))).toBeLessThan(Date.UTC(2028, 0, 1))', FIRST_RED],
    ["git", '  expect(execFileSync("git", ["log", "--oneline"], { encoding: "utf8" })).not.toBe("")', "asks git about this repository"],
    ["the load", '  expect(fs.readFileSync("/proc/loadavg", "utf8")).not.toBe("")', "reads how busy the machine is (/proc/loadavg)"],
    ["luck: it is green at the second try", '  expect(1).toBe(1)\n})\nit("luck", { retry: 1 }, () => {\n  fs.appendFileSync(`${process.env.TMPDIR}/n`, "x")\n  expect(fs.readFileSync(`${process.env.TMPDIR}/n`, "utf8")).toHaveLength(2)', "a test was green only at a later try"],
    ["a file that changes while it runs", '  expect(fs.readFileSync("data/in.txt", "utf8")).toBe("7\\n")\n  fs.writeFileSync("data/in.txt", "7\\n")', "data/in.txt changed while it ran"],
    ["a folder that changes while it runs", '  expect(fs.readdirSync("data")).toHaveLength(2)\n  fs.writeFileSync("data/new.txt", "7\\n")\n  fs.rmSync("data/new.txt")', "data changed while it ran"],
  ])("no key for a test that depends on %s", async (_, body, reason) => {
    test("no-key", body)
    expect(await measured("tests/no-key.test.ts")).toMatchObject({ none: reason, key: null })
  })

  it("a red first try is told before the second one, with what it said, and never counts as green (T-P6-575)", async () => {
    const told: { output: string; file: string }[] = []
    const firstRed = (run: { output: string; file: string }) => void told.push(run)
    // Red by luck, and not by the date: nothing says that the date is the cause.
    const marker = path.join(dir, "tried")
    test("luck", `  const again = fs.existsSync(${JSON.stringify(marker)})\n  fs.writeFileSync(${JSON.stringify(marker)}, "")\n  expect(again, "the first try says this").toBe(true)`)
    const record = green(await measured("tests/luck.test.ts", tracer, { firstRed }))
    expect(record).toMatchObject({ key: null, none: expect.stringContaining(FIRST_RED) })
    expect(JSON.stringify(record)).not.toContain("the first try says this")
    expect(told).toEqual([expect.objectContaining({ file: "tests/luck.test.ts", ending: "exit code 1", output: expect.stringContaining("the first try says this") })])
    // Red both times is red, and the first is told too.
    test("luck", '  expect(1, "both tries").toBe(2)')
    expect(await measured("tests/luck.test.ts", tracer, { firstRed })).toMatchObject({ red: expect.stringContaining("both tries") })
    expect(told).toHaveLength(2)
    test("luck", "  expect(1).toBe(1)")
    expect(green(await measured("tests/luck.test.ts", tracer, { firstRed })).key).not.toBeNull()
    expect(told).toHaveLength(2)
  })

  it("no key for a green file with a test that was skipped", async () => {
    test("part", '  expect(1).toBe(1)\n})\nit.skipIf(true)("s", () => {')
    expect(await measured("tests/part.test.ts")).toMatchObject({ counts: { passed: 1, skipped: 1 }, none: SKIPPED, key: null })
  })

  it("a folder that was only asked about may change while the test runs", async () => {
    test("asks", '  expect(fs.existsSync("data")).toBe(true)\n  fs.writeFileSync("data/new.txt", "7\\n")\n  fs.rmSync("data/new.txt")')
    expect(await measured("tests/asks.test.ts")).toMatchObject({ none: null })
  })

  it("the other date keeps the class, the text of a given time and the measured times", async () => {
    test("dates", `  const now = new Date()
  expect(now).toBeInstanceOf(Date)
  expect(now.constructor).toBe(Date)
  expect(Math.abs(now.getTime() - Date.now())).toBeLessThan(5000)
  expect(new Date(Date()).getFullYear()).toBe(now.getFullYear())
  expect(new Date(0).toISOString()).toBe("1970-01-01T00:00:00.000Z")
  expect(new Date(2020, 1, 3).getMonth()).toBe(1)
  expect(Date.UTC(1970, 0, 2)).toBe(86400000)
  expect(new (class extends Date {})(5).getTime()).toBe(5)`)
    expect(await measured("tests/dates.test.ts")).toMatchObject({ none: null })
  })

  it("a test puts a clock of its own over the other date, which asks the one below it", async () => {
    test("own-clock", `  const below = Date.now
  const spy = vi.spyOn(Date, "now").mockImplementation(() => below() + 60_000)
  expect(Date.now() - below()).toBeGreaterThan(59_000)
  expect(Date.now() - below()).toBeLessThan(61_000)
  spy.mockRestore()
  expect(Math.abs(new Date().getTime() - Date.now())).toBeLessThan(5000)`, 'import { vi } from "vitest"')
    expect(await measured("tests/own-clock.test.ts")).toMatchObject({ none: null })
  })

  it("the recorded answers of Lean are those of the machine, and none of them is an input", async () => {
    test("probe", '  const dir = `${process.env.XDG_CACHE_HOME}/tslean/lean-probe`\n  const first = !fs.existsSync(`${dir}/k.json`)\n  if (first) fs.writeFileSync(`${dir}/k.json`, "")\n  expect(fs.readdirSync(dir)).toEqual(["k.json"])')
    await new Promise((resolve) => setTimeout(resolve, 40))
    const env = { ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "ci", XDG_CACHE_HOME: path.join(dir, "cache") }
    const once = async () => green(await measure({ root, file: "tests/probe.test.ts", settings, shared: "tools", tracer, env }))
    const first = await once()
    expect(first).toMatchObject({ none: null })
    expect(readdirSync(path.join(dir, "cache/tslean/lean-probe"))).toEqual(["k.json"])
    expect((await once()).key).toBe(first.key)
    expect(first.looks.filter((name: string) => name.includes("lean-probe"))).toEqual([])
  })

  it("a run gets the folder of the repository, and none of the variables that are not in its key", async () => {
    test("env", '  expect(process.env.PWD).toBe(process.cwd())\n  for (const name of ["TSL_CHECK_PROFILE", "TSL_HEAVY_TOKEN", "CLAUDECODE", "npm_config_x"]) expect(process.env[name]).toBeUndefined()')
    expect((await runAlone({ root, file: "tests/env.test.ts", settings, env: { ...process.env, TSL_CHECK_PROFILE: "ci", TSL_HEAVY_TOKEN: "1", CLAUDECODE: "1", npm_config_x: "1", PWD: "/" } })).green).toBe(true)
  })

  it("the temporary folder and the caches of a run are its own and empty", async () => {
    test("own", '  const [t, c] = [process.env.TMPDIR!, process.env.XDG_CACHE_HOME!]\n  expect(fs.readdirSync(c)).toEqual(["tslean"])\n  expect(fs.readdirSync(`${c}/tslean`)).toEqual(["lean-probe"])\n  expect(t).toMatch(/\\/tm\\d+-\\w+\\/t$/)\n  fs.writeFileSync(`${c}/left`, "")')
    // On GitHub no answer of Lean is kept, so there the folder for them would not be made.
    const env = { ...process.env, GITHUB_ACTIONS: "", TSL_CHECK_PROFILE: "ci", XDG_CACHE_HOME: path.join(dir, "cache") }
    for (const _ of [1, 2]) expect((await runAlone({ root, file: "tests/own.test.ts", settings, env })).green).toBe(true)
  })

  const environment = () => {
    const { NODE_OPTIONS: _, GITHUB_ACTIONS: __, TSL_LAKE: ___, ...env } = process.env
    return { ...env, TSL_CHECK_PROFILE: "ci" }
  }
  const cli = (...args: string[]) => {
    const result = runCommand(process.execPath, [CLI, ...args, "--records", path.join(dir, "store")], { cwd: root, env: environment() })
    return { status: result.code, text: `${result.stdout}${result.stderr}` }
  }
  /** The commands read the installed packages; here they are a small folder of their own, with vitest behind a link of its own. */
  const install = () => {
    rmSync(path.join(root, "node_modules"))
    mkdirSync(path.join(root, "node_modules/.pnpm"), { recursive: true })
    writeFileSync(path.join(root, "node_modules/.pnpm/lock.yaml"), "")
    mkdirSync(path.join(root, "node_modules/vitest"))
    writeFileSync(path.join(root, "node_modules/vitest/package.json"), '{ "name": "vitest", "type": "module", "exports": "./index.js" }')
    writeFileSync(path.join(root, "node_modules/vitest/index.js"), `export * from ${JSON.stringify(path.join(REPO, "node_modules/vitest/dist/index.js"))}\n`)
    put("packages/p/package.json", "{}\n")
    put("lean-toolchain", readFileSync(path.join(REPO, "lean-toolchain"), "utf8"))
    put("lakefile.toml", 'name = "t"\n')
    put("lake-manifest.json", '{"version": "1.2.0", "packagesDir": ".lake/packages", "packages": [], "name": "t", "lakeDir": ".lake"}\n')
    put(".gitignore", "node_modules\n.tmp/\n.lake/\n")
    test("alone", "  expect(1).toBe(1)")
    git("add", "-A")
    git("commit", "-qm", "installed")
  }

  it("the shared part: a variable of the list counts, and no other, nor a folder of the PATH that has no program; it says what differs (T-P6-737)", () => {
    install()
    const now: Record<string, string | undefined> = environment()
    const of = (extra: Record<string, string | undefined>) => sharedPart(root, { ...now, TSL_HEAVY_TOKEN: "1", ...extra })
    const base = of({})
    for (const extra of [{ TSL_HEAVY_TOKEN: "2" }, { TSL_HEAVY_TOKEN: undefined }, { TMPDIR: "/elsewhere" }, { CLAUDE_SESSION: "x", SHLVL: "9" }, { TSL_CHECK_PROFILE: undefined }, { TSL_VITEST_WORKERS: "3" }, { npm_config_y: "1" }, { MERGE: "--merge" }, { PATH: `${path.join(dir, "elsewhere")}:${now["PATH"]}` }]) expect(of(extra), JSON.stringify(extra)).toBe(base)
    // The folder of the session's guard: its name does not count, and all that is in it does once it holds a program (T-P6-737).
    const guard = (id: string, files: Record<string, string> = {}) => {
      const at = path.join(dir, ".claude/rm-guard", id)
      mkdirSync(path.join(at, "direct"), { recursive: true })
      for (const [name, text] of Object.entries(files)) writeFileSync(path.join(at, name), text, { mode: name === "rm" ? 0o755 : 0o644 })
      return of({ PATH: `${at}:${now["PATH"]}` })
    }
    const guarded = guard("1f")
    expect(guard("2e")).toBe(guarded)
    expect(guard("3d", { words: "a note" })).toBe(guarded)
    const withProgram = guard("4c", { rm: "#!/bin/sh\nexit 1\n" })
    expect(withProgram).not.toBe(guarded)
    expect(guard("5b", { rm: "#!/bin/sh\nexit 1\n" })).toBe(withProgram)
    for (const written of ["rm-guard/5b/", "rm-guard//5b"]) expect(of({ PATH: `${dir}/.claude/${written}:${now["PATH"]}` }), written).toBe(withProgram)
    const naming = (id: string) => guard(id, { rm: `#!/bin/sh\necho ${id}\n` })
    expect(naming("aa1")).toBe(naming("bb2"))
    for (const [id, files] of Object.entries({ "6a": { rm: "#!/bin/sh\nexit 2\n" }, "7a": { rm: "#!/bin/sh\nexit 1\n", words: "a note" }, "8a": { rm: "#!/bin/sh\nexit 1\n", "direct/x": "" } })) expect(guard(id, files), id).not.toBe(withProgram)
    expect(changedParts(base, of({ QADI_PIN: "x", TZ: "Asia/Tokyo" }))).toEqual(["the environment (QADI_PIN, TZ)"])
    expect(changedParts(of({ QADI_PIN: "x" }), base)).toEqual(["the environment (QADI_PIN)"])
    expect(changedParts(base, guard("1f"))).toEqual(["the environment (PATH)"])
    put("node_modules/vitest/more.js", "")
    expect(of({}), "an installed package").not.toBe(base)
  })

  it("keys says why a file can have no key, as long as its inputs are the ones it was measured with (T-P6-417)", () => {
    install()
    test("busy", '  fs.readFileSync("/proc/loadavg")\n  expect(fs.readFileSync("data/in.txt", "utf8")).not.toBe("")')
    expect(cli("measure", "tests/busy.test.ts")).toMatchObject({ status: 0 })
    expect(cli("keys").text).toContain("reads how busy the machine is (/proc/loadavg)")
    put("data/in.txt", "9\n")
    expect(cli("keys").text).not.toContain("reads how busy")
  })

  // It takes about 24 s alone: the limit is there for a hang, not to measure speed.
  it("measure, keys and shadow: a change skips the test files that do not read it, and a red one that was skipped is named", () => {
    install()
    const from = git("rev-parse", "HEAD")
    const first = cli("measure", "--jobs", "2")
    expect(first, first.text).toMatchObject({ status: 0 })
    expect(cli("keys").text).toContain("2 files")
    expect(cli("measure").text).toContain("0 of 2 test files to measure")
    put("data/in.txt", "9\n")
    git("commit", "-qam", "2")
    expect(cli("keys").text).toMatch(/1 files, .*: would be reused\n(?:.*\n)*.*1 files, .*: changed|1 files, .*: changed\n(?:.*\n)*.*1 files, .*: would be reused/)
    writeFileSync(path.join(dir, "log"), " ❯ |unit| tests/reads.test.ts (1 test | 1 failed) 30ms\n ✓ |unit| tests/alone.test.ts (1 test) 10ms\n")
    const right = cli("shadow", from, "HEAD", "--log", path.join(dir, "log"))
    expect(right, right.text).toMatchObject({ status: 0 })
    expect(right.text).toContain("1 of 2 files would be skipped, 25.0 % of the test time; 0 wrong")
    writeFileSync(path.join(dir, "log"), " ❯ |unit| tests/alone.test.ts (1 test | 1 failed) 10ms\n")
    const wrong = cli("shadow", from, "HEAD", "--log", path.join(dir, "log"))
    expect(wrong, wrong.text).toMatchObject({ status: 0 })
    expect(wrong.text).toContain("WRONG SKIP tests/alone.test.ts\n  tests/alone.test.ts: green again alone at its commit: no change made it red")
    git("commit", "-q", "--allow-empty", "-m", "3")
    const elsewhere = cli("shadow", from, "HEAD~1", "--log", path.join(dir, "log"))
    expect(elsewhere, elsewhere.text).toMatchObject({ status: 1 })
    expect(elsewhere.text).toContain("not run again; check out HEAD~1 here and ask again")
    // An input the list does not have: the skip is wrong, and it stays red.
    const alone = readRecord(path.join(dir, "store"), "tests/alone.test.ts")!
    test("alone", "  expect(1).toBe(2)")
    git("commit", "-qam", "4")
    writeRecord(path.join(dir, "store"), { ...alone, endedAt: Date.now(), looks: ["package.json"] })
    const still = cli("shadow", from, "HEAD", "--log", path.join(dir, "log"))
    expect(still, still.text).toMatchObject({ status: 1 })
    expect(still.text).toContain("tests/alone.test.ts: RED AGAIN ALONE: a wrong skip")
    // The red file loses its record.
    expect(cli("measure")).toMatchObject({ status: 1 })
    expect(existsSync(path.join(dir, "store/tests__reads.test.ts"))).toBe(false)
    const outputs = redOutputsOf(path.join(dir, "store"))
    expect(readdirSync(outputs).length).toBeGreaterThan(0)
    for (const name of readdirSync(outputs)) expect(readFileSync(path.join(outputs, name), "utf8"), name).toContain("\nend of the run: exit code 1\n")
  }, 120_000)

  it("measure keeps the output of a red first try, with its commit and the load, and says where (T-P6-575)", () => {
    install()
    test("dated", '  expect(new Date().getTime(), "what the first try said").toBeLessThan(Date.UTC(2028, 0, 1))')
    const run = cli("measure", "tests/dated.test.ts")
    expect(run, run.text).toMatchObject({ status: 0 })
    const outputs = redOutputsOf(path.join(dir, "store"))
    const [name, ...more] = readdirSync(outputs)
    expect([name, more]).toEqual([expect.stringMatching(/^tests__dated\.test\.ts\..*\.first-try\.txt$/), []])
    expect(run.text).toMatch(/first try of tests\/dated\.test\.ts red after .* with the date moved ahead, its output is in .*; a second try follows/)
    expect(run.text).toContain(`: ${FIRST_RED}`)
    expect(run.text).toContain("1 measured, 0 red")
    expect(readFileSync(path.join(outputs, name!), "utf8")).toMatch(/^tests\/dated\.test\.ts, red alone after \d+ ms\ncommit: [0-9a-f]{40}[^\n]*\nload of the machine during the run: \d[^\n]*\nend of the run: exit code 1\nhow it ran: with the date moved ahead; [^\n]*\n\n[^]*what the first try said/)
  }, 120_000)

  it.runIf(overlays)("prove: a complete list is the same with everything else spoiled", () => {
    install()
    expect(cli("measure")).toMatchObject({ status: 0 })
    writeFileSync(path.join(dir, "edits.json"), JSON.stringify([{ file: "data/other.txt", from: "8", to: "80" }, { file: "src/b.ts", from: "7", to: "70" }]))
    const whole = cli("prove", "--edits", path.join(dir, "edits.json"))
    expect(whole, whole.text).toMatchObject({ status: 0 })
    expect(whole.text).toContain("2 test files with everything else spoiled, 0 not the same; 3 skips of a listed edit proved")
    expect(git("status", "--porcelain")).toBe("")
  })

  it.runIf(overlays)("prove: a path taken off a list is found", () => {
    install()
    expect(cli("measure", "tests/reads.test.ts")).toMatchObject({ status: 0 })
    const store = path.join(dir, "store")
    const record = readRecord(store, "tests/reads.test.ts")!
    const short = { ...record, looks: record.looks.filter((name: string) => name !== "src/b.ts") }
    rmSync(path.join(store, record.file.replaceAll("/", "__")), { recursive: true }) // not dropRecord: no run that began before that counts again
    writeRecord(store, short)
    expect(cli("prove", "tests/reads.test.ts")).toMatchObject({ status: 1, text: expect.stringContaining("1 records are not of this tree") })
    writeRecord(store, { ...short, key: keyMaker(worktree(root), sharedPart(root, environment()))(short) })
    const found = cli("prove", "tests/reads.test.ts")
    expect(found, found.text).toMatchObject({ status: 1 })
    expect(found.text).toContain("MISSED tests/reads.test.ts")
  })

  it.runIf(overlays)("prove: a folder taken off a list is found", () => {
    install()
    test("names", '  expect(fs.readdirSync("data")).toHaveLength(2)')
    git("add", "-A")
    git("commit", "-qm", "names")
    expect(cli("measure", "tests/names.test.ts")).toMatchObject({ status: 0 })
    expect(cli("prove", "tests/names.test.ts")).toMatchObject({ status: 0 })
    const store = path.join(dir, "store")
    const record = readRecord(store, "tests/names.test.ts")!
    expect(record.lists).toContain("data")
    const short = { ...record, lists: record.lists.filter((name: string) => name !== "data") }
    rmSync(path.join(store, record.file.replaceAll("/", "__")), { recursive: true }) // not dropRecord: no run that began before that counts again
    writeRecord(store, { ...short, key: keyMaker(worktree(root), sharedPart(root, environment()))(short) })
    expect(cli("prove", "tests/names.test.ts")).toMatchObject({ status: 1, text: expect.stringContaining("MISSED tests/names.test.ts") })
  })
})
