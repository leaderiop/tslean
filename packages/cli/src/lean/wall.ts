import { lstatSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { arch, tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { findProgram, onLinux } from "./adapter.ts"

/** A wall around code that is not ours (T-P6-472). To build a proof library runs its code, and to read its compiled files
 * follows its pointers; both run behind this wall.
 *
 * What is behind it sees the programs of the system and the folders it is given, and no other file. It can write only into
 * the folders that a call names, and into a `/tmp` that is gone afterwards. It has no network, no `/run` with the services
 * of the system and of the user, no keyring of the kernel, and no environment but the one it is given. No process of it is
 * left when the call returns: it is the first one of its namespace itself, and the system tells its end once all the others are gone.
 * When the call dies in any other way, at any time, they end too ({@link HOLD}). Nothing that the caller has open is open there ({@link ALONE}).
 *
 * `bwrap` makes the wall. Whether a system allows all this is tried, never guessed: {@link openWall} runs a probe behind
 * the very wall it gives. */

/** A program with its arguments and its whole environment. */
export interface Walled {
  readonly path: string
  readonly args: readonly string[]
  readonly env: Readonly<Record<string, string>>
}

/** A folder, and where the program finds it. */
export interface Place {
  readonly from: string
  readonly to: string
  readonly writes?: boolean
}

/** One call behind the wall. */
export interface WallCall {
  /** The folder it starts in: one that can be read. */
  readonly cwd: string
  /** Instead of all other folders, those of the wall too: what this call has, an outer place before those in it. */
  readonly places?: readonly Place[]
  /** The folders that it can write; they exist. */
  readonly writes?: readonly string[]
  /** Folders of this call alone that it can read. */
  readonly reads?: readonly string[]
  readonly env?: Readonly<Record<string, string>>
}

export interface Wall {
  /** How to start `command` (a full path) behind the wall. */
  start(command: string, args: readonly string[], call: WallCall): Walled
  /** All that decides what a call finds, but for the call itself: what was made behind another wall was made of something else. */
  readonly rules: string
  close(): void
}

/** Why there is no wall. */
export interface NoWall {
  readonly reason: string
}

export interface WallRequest {
  /** The folders that every call can read. */
  readonly reads: readonly string[]
  /** How one call is run: the exit code and what it printed. */
  readonly run: (program: Walled) => { readonly exit: number; readonly output: string }
}

/** What every program needs of the system. A name that is a link (`/bin`) is entered; one that is not there is left out. */
const SYSTEM = ["/usr", "/bin", "/lib", "/lib32", "/lib64", "/nix/store", "/etc/ld.so.cache", "/etc/ld.so.conf", "/etc/ld.so.conf.d", "/etc/alternatives"]
/** What the wall itself puts there. */
const MADE = ["/proc", "/dev", "/tmp"]
const HOME = "/home/build"
const NAMESPACES = ["user", "mnt", "pid", "net", "ipc", "uts"]

/** The calls to the keyrings of the kernel (`add_key`, `request_key`, `keyctl`) are refused, as is every call of another
 * machine type. No namespace shuts them off. The program is one of the kernel's packet filters: `[code, jump if true, jump if
 * false, value]`, eight bytes each. */
const FILTER: readonly (readonly [number, number, number, number])[] = [
  [0x20, 0, 0, 4], // the machine type
  [0x15, 1, 0, 0xc000003e], // x86-64: to its calls
  [0x15, 4, 7, 0xc00000b7], // AArch64: to its calls; any other: refuse
  [0x20, 0, 0, 0], // x86-64: the number of the call
  [0x35, 5, 0, 0x40000000], // the second table of numbers (x32): refuse
  [0x35, 0, 3, 248],
  [0x25, 2, 3, 250], // 248 to 250: refuse
  [0x20, 0, 0, 0], // AArch64: the number of the call
  [0x35, 2, 0, 217],
  [0x06, 0, 0, 0x7fff0000], // allow
  [0x06, 0, 0, 0x00050001], // refuse: EPERM
  [0x25, 0, 1, 219], // AArch64, from 217: above 219 allow
  [0x06, 0, 0, 0x7fff0000],
  [0x06, 0, 0, 0x00050001],
]

function filterBytes(): Uint8Array {
  const bytes = new Uint8Array(FILTER.length * 8)
  const view = new DataView(bytes.buffer)
  FILTER.forEach(([code, yes, no, value], i) => {
    view.setUint16(i * 8, code, true)
    view.setUint8(i * 8 + 2, yes)
    view.setUint8(i * 8 + 3, no)
    view.setUint32(i * 8 + 4, value, true)
  })
  return bytes
}

/** A call that the filter forbids, and a program that makes it. */
export interface ForbiddenCall {
  readonly name: string
  /** It goes by the table of the 32-bit x86. A kernel that has none stops the program instead, so this one says {@link AT_THE_CALL} just before. */
  readonly old: boolean
  readonly program: Uint8Array
}

/** What a program answers when its call was not permitted (EPERM), and when it was answered in any other way. 0, 1 and what a shell
 * says of a program that it cannot start mean neither. */
const [NOT_PERMITTED, ANSWERED] = [42, 43]
/** What a shell says of a program that the system stopped for an invalid access (SIGSEGV). */
const STOPPED = 139
/** The line of a program that came as far as its call: what was stopped without it was stopped for another reason. */
const AT_THE_CALL = "at the call"

const words = (...values: readonly number[]): readonly number[] => values.flatMap((value) => [value & 255, (value >>> 8) & 255, (value >>> 16) & 255, value >>> 24])

/** The smallest program of Linux around `code`: one header, one part that is loaded, and the code. */
function programOf(machine: number, code: readonly number[]): Uint8Array {
  const [start, head] = [0x400000, 64 + 56]
  const size = head + code.length
  return Uint8Array.from([
    0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, ...words(0, 0), // ELF, 64 bits, the low byte first
    2, 0, machine, 0, ...words(1, start + head, 0, 64, 0, 0, 0, 0), // it is run at `start + head`; the part is described at 64
    64, 0, 56, 0, 1, 0, 0, 0, 0, 0, 0, 0,
    ...words(1, 5, 0, 0, start, 0, start, 0, size, 0, size, 0, 0x10000, 0), // the whole file, to be read and run
    ...code,
  ])
}

/** `code`, and before it the line {@link AT_THE_CALL}. */
function speaking(code: readonly number[]): readonly number[] {
  const text = [...new TextEncoder().encode(`${AT_THE_CALL}\n`)]
  return [
    0xb8, ...words(1), 0xbf, ...words(1), // eax = 1 (write), edi = 1
    0x48, 0x8d, 0x35, ...words(7 + code.length), // rsi = where the text is, counted from the next instruction
    0xba, ...words(text.length), 0x0f, 0x05, // edx = its length; syscall
    ...code, ...text,
  ]
}

/** Makes the call `number` with nothing but zeros, which no keyring answers with a change, and ends with what came of it. */
const onX86 = (number: number, old = false): Uint8Array => programOf(0x3e, (old ? speaking : (code: readonly number[]) => code)([
  0x31, 0xff, 0x31, 0xf6, 0x31, 0xd2, 0x45, 0x31, 0xd2, 0x45, 0x31, 0xc0, 0x31, 0xdb, 0x31, 0xc9, // edi, esi, edx, r10d, r8d, ebx, ecx = 0
  0xb8, ...words(number), ...(old ? [0xcd, 0x80] : [0x0f, 0x05]), // eax = number; int 0x80, or syscall
  0xbf, ...words(NOT_PERMITTED), 0x83, 0xf8, 0xff, 0x74, 5, // edi = 42; when eax is -1 (EPERM), over the next
  0xbf, ...words(ANSWERED), // edi = 43
  0xb8, ...words(60), 0x0f, 0x05, // exit
]))
const onArm = (number: number): Uint8Array => programOf(0xb7, words(
  0xd2800000, 0xd2800001, 0xd2800002, 0xd2800003, 0xd2800004, // x0 to x4 = 0
  0xd2800008 + number * 32, 0xd4000001, // x8 = number; svc
  0x3100041f, 0x1a9f07e0, // w0 = whether w0 is not -1 (EPERM)
  0x11000000 + NOT_PERMITTED * 1024, // w0 = w0 + 42
  0xd2800008 + 93 * 32, 0xd4000001, // exit
))

const KEYRINGS = ["add_key", "request_key", "keyctl"]
/** The calls to the keyrings on a machine, by each table of numbers that a 64-bit program can use there. */
export const FORBIDDEN: Readonly<Partial<Record<string, readonly ForbiddenCall[]>>> = {
  x64: KEYRINGS.flatMap((name, i) => [
    { name, old: false, program: onX86(248 + i) },
    { name: `${name} of x32`, old: false, program: onX86(0x40000000 + 248 + i) },
    { name: `${name} of the 32-bit x86`, old: true, program: onX86(286 + i, true) },
  ]),
  arm64: KEYRINGS.map((name, i) => ({ name, old: false, program: onArm(217 + i) })),
}
/** The machines where these programs were run, and the trial was seen to tell a wall from none. The programs for AArch64 were only read with
 * a disassembler: until somebody has run the tests of the wall there, it has no wall. */
const SHOWN_ON: ReadonlySet<string> = new Set(["x64"])

/** The first process of the outer namespace, which ends all that is behind the wall when the call dies (T-P6-816). It waits for the end of a pipe
 * that only the call can write to. The system closes that end however the call dies, this shell ends, and with the first process of a namespace
 * the system ends all others in it, those of the namespaces inside too. No number and no name of a process is used for it.
 *
 * `--die-with-parent` of `bwrap` is not enough: it is a signal that the kernel forgets when a program starts with another AppArmor profile, and
 * the profile for `bwrap` of Ubuntu 26.04 gives each program behind a wall another one. Everywhere it comes too late when `bwrap` is killed
 * while it makes the wall.
 *
 * What `bwrap` tells of itself goes to 3, and `ready` to 7. 4 reads the same pipe: when the call dies just then and nobody reads there, the system
 * stops `bwrap`, and its child, in which nothing foreign runs, waits for good. That was seen once, and no test fails without the 4. */
const HOLD = "echo ready >&7; exec 4<&- 7>&-; while read -r _; do :; done"
/** What becomes `bwrap` in the outer namespace has the pipe no more, so nothing behind the wall can keep it open. */
const INSIDE = 'exec 4<&- 5>&- 6<&-; exec "$@"'
/** The last step before the program behind the wall: it starts only when nothing is open there but 0, 1 and 2, and each of them is a pipe, a socket or
 * `/dev/null`. What is open needs no name to be read, written or left, so no mount hides it. Above 128 no exit code is an answer. What the shell adds to
 * the environment is taken away again; `nice` stands there because `env` takes the path of a program with a `=` in it for a variable. */
const ALONE = `no() { echo "behind the wall descriptor $1 is open: $(readlink "/proc/$$/fd/$1")" >&2; exit 255; }
[ -L /proc/self/fd/1 ] || { echo "behind the wall it cannot be told what is open" >&2; exit 255; }
for each in /proc/self/fd/*; do
  case \${each##*/} in [012]) [ -p "$each" ] || [ -S "$each" ] || [ "$each" -ef /dev/null ] || no "\${each##*/}";; *) [ ! -L "$each" ] || no "\${each##*/}";; esac
done
exec env -u _ -u SHLVL -u OLDPWD nice -n 0 "$@"`
/** Hands the filter over as descriptor 9 and the arguments of the wall as descriptor 8, and closes what the caller has open besides. A shell knows
 * no number above 9, so there the caller puts `/dev/null` ({@link withNothingElse}), which `bwrap` reads as a list of no arguments and closes. What
 * is anything else is refused here: `bwrap` would take its text for arguments. The
 * program behind the wall reads its command line in `/proc/1/cmdline`, and that names no folder of the user then.
 *
 * Then it makes the outer namespace and becomes `nsenter`, which starts the wall in it. The pipe (5: this end, 6: the end of {@link HOLD}) has a name
 * only until both are open. The namespace is the one that `bwrap` names, whatever has the number of its process by then. It has no network, as the
 * wall: so a system that refuses a wall says here why, as it would there. */
const START = `exec 9<"$1" 8<"$2" 3>&- 4>&- 5>&- 6>&- 7>&-
null=
for each in /proc/self/fd/*; do
  fd=\${each##*/}
  case $fd in [0-9]) continue;; esac
  [ -L "$each" ] || continue
  [ "$each" -ef /dev/null ] || { echo "the program behind the wall would get descriptor $fd of the caller" >&2; exit 255; }
  null="$null --args $fd"
done
mkfifo "$2.end" && exec 7<>"$2.end" 6<"$2.end" 5>"$2.end" 7>&- && rm "$2.end" || exit 1
told=$("$7" $null --unshare-user --unshare-pid --unshare-net --as-pid-1 --ro-bind / / --info-fd 3 -- "$3" -c "$5" tsl-wall-hold <&6 3>&1 7>&1 4</proc/self/fd/3 >/dev/null 5>&- 6<&- 8<&- 9<&- &)
case $told in *ready) ;; *) exit 1;; esac
pid=\${told#*'"child-pid": '} space=\${told#*'"pid-namespace": '}
exec 6<"/proc/\${pid%%[!0-9]*}/ns/user" 4<"/proc/\${pid%%[!0-9]*}/ns/pid" || exit 1
[ "$(readlink /proc/self/fd/4)" = "pid:[\${space%%[!0-9]*}]" ] || { echo "the outer namespace is gone" >&2; exit 1; }
sh=$3 nsenter=$4 inside=$6 bwrap=$7; shift 7
exec "$nsenter" --user=/proc/self/fd/6 --pid=/proc/self/fd/4 --preserve-credentials "$sh" -c "$inside" tsl-wall-inside "$bwrap" $null "$@"`
/** What {@link START} needs besides `bwrap`: of util-linux and of coreutils. `setpriv` ends the call with the thread that started it. */
const HELPERS = ["setpriv", "nsenter", "mkfifo", "readlink", "rm", "env", "nice"]

/** What the program behind the wall can say of itself: whether it can write into each folder that is only read and into the
 * one that it may write, what is mounted there, its number and namespaces, and what each forbidden call answers. Those programs are started
 * in the `/tmp` of the wall: programs of the folder for temporary files may be forbidden (`noexec`). Where there is no wall, that is the `/tmp`
 * of the machine: so the program has a name that nobody knows before, and is taken away. No name of a folder is read:
 * whatever lies beside our folders at that time would be an input of each test that starts a wall. */
const probeOf = (calls: readonly ForbiddenCall[]): string => `name=$1; mine=$2; shift 2
for dir in "$@"; do (: > "$dir/$name") 2>/dev/null && echo "wrote $dir"; done
(: > "$mine/$name") 2>/dev/null && echo "mine"
while read -r mount; do printf 'mount %s\\n' "$mount"; done < /proc/self/mountinfo
echo "process $$"
for ns in ${NAMESPACES.join(" ")}; do echo "ns $ns $(readlink "/proc/self/ns/$ns")"; done
for call in ${calls.map((_, i) => i).join(" ")}; do { cp "$mine/call-$call" "/tmp/$name" && "/tmp/$name"; } 2>/dev/null; echo "call $call $?"; done
rm -f "/tmp/$name"
echo whole`

const isThere = (path: string): boolean => {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

/** The names of folders without a link, each once, an outer one before those in it: the later is mounted over the earlier. */
const real = (dirs: readonly string[]): readonly string[] => [...new Set(dirs.map((dir) => realpathSync(dir)))].sort((a, b) => a.length - b.length)

/** The wall for `reads`, tried, or why there is none. */
export function openWall({ reads: asked, run }: WallRequest): Wall | NoWall {
  if (!onLinux) return { reason: "it needs the namespaces of Linux, and this is another system" }
  const [bwrap, sh] = ["bwrap", "sh"].map(findProgram)
  if (bwrap == null) return { reason: "the program bwrap (package bubblewrap) is not installed" }
  if (sh == null) return { reason: "there is no sh" }
  const helpers = HELPERS.map((name) => [name, findProgram(name)] as const)
  const missing = helpers.filter(([, path]) => path === null).map(([name]) => name)
  if (missing.length > 0) return { reason: `nothing would end the program behind it when the run is stopped: ${missing.join(", ")} (packages util-linux and coreutils) not found` }
  const [setpriv, nsenter] = helpers.map(([, path]) => path!) as [string, string]
  /** The environment of the program that builds the wall. */
  const outside = { PATH: [...new Set(["/usr/bin", "/bin", ...helpers.map(([, path]) => dirname(path!))])].join(":") }
  const calls = FORBIDDEN[arch()]
  if (calls === undefined) return { reason: `its filter of calls knows x86-64 and AArch64, and this is ${arch()}` }
  if (!SHOWN_ON.has(arch())) return { reason: `the programs that try its filter of calls were never run on a machine like this one (${arch()}), so nothing shows that it holds here` }
  const reads = real(asked.filter((dir) => statSync(dir, { throwIfNoEntry: false }) !== undefined))
  const own = realpathSync(mkdtempSync(join(tmpdir(), "tsl-wall-")))
  const filter = join(own, "filter")
  writeFileSync(filter, filterBytes())
  calls.forEach(({ program }, i) => writeFileSync(join(own, `call-${i}`), program, { mode: 0o755 }))
  let started = 0
  /** The arguments of `bwrap` for one call. `--as-pid-1`: otherwise a process of bwrap is the first one behind the wall. It shows its
   * environment, with the folder where it was started, and bwrap tells the end of the program while others still write. `--unshare-user`: with
   * `--unshare-all` alone `bwrap` goes on without a user namespace of its own where it can make none, and the probe would see the outer one. */
  const argsOf = (given: Readonly<Record<string, string>>, placed: readonly Place[], cwd: string): readonly string[] => [
    "--unshare-all", "--unshare-user", "--as-pid-1", "--new-session", "--clearenv", "--seccomp", "9",
    ...Object.entries(given).flatMap(([name, value]) => ["--setenv", name, value]),
    ...SYSTEM.flatMap((path) => ["--ro-bind-try", path, path]),
    // The names of the keys that the kernel holds for the user are in /proc/keys.
    "--proc", "/proc", "--ro-bind-try", "/dev/null", "/proc/keys", "--dev", "/dev", "--tmpfs", "/tmp", "--dir", HOME,
    ...placed.flatMap(({ from, to, writes }) => [writes === true ? "--bind" : "--ro-bind", from, to]),
    "--remount-ro", "/", "--chdir", cwd,
  ]
  const environment = (env: Readonly<Record<string, string>>): Readonly<Record<string, string>> => ({ PATH: "/usr/bin:/bin", HOME, TMPDIR: "/tmp", LANG: "C.UTF-8", ...env })
  const wall: Wall = {
    rules: JSON.stringify([argsOf(environment({}), [], ""), FILTER, START, HOLD, INSIDE, ALONE]),
    start(command, args, { cwd, places, writes = [], reads: also = [], env = {} }) {
      const itself = (writes: boolean) => (path: string): Place => ({ from: path, to: path, writes })
      const placed = places?.map((each) => ({ ...each, from: realpathSync(each.from) })) ?? [...real([...reads, ...also]).map(itself(false)), ...real(writes).map(itself(true))]
      const list = join(own, `args-${(started += 1)}`)
      writeFileSync(list, argsOf(environment(env), placed, places === undefined ? realpathSync(cwd) : cwd).map((each) => `${each}\0`).join(""), "utf8")
      return {
        path: setpriv,
        args: ["--pdeathsig", "KILL", sh, "-c", START, "tsl-wall", filter, list, sh, nsenter, HOLD, INSIDE, bwrap, "--args", "8", "--", sh, "-c", ALONE, "tsl-wall-alone", command, ...args],
        env: outside,
      }
    },
    close: () => rmSync(own, { recursive: true, force: true }),
  }
  let refused: string | null
  try {
    refused = probe(wall, reads, own, sh, run, calls)
  } catch (error) {
    // No answer at all, or one that cannot be read, is no wall.
    refused = `it could not be tried: ${(error instanceof Error ? error.message : String(error)).split("\n")[0]!.slice(0, 300)}`
  }
  if (refused === null) return wall
  wall.close()
  return { reason: refused }
}

/** The setting of Ubuntu's kernel by which only programs with an AppArmor profile get rights in a user namespace of their own. */
const RESTRICTED = "/proc/sys/kernel/apparmor_restrict_unprivileged_userns"

/** What likely stopped `bwrap`, when it failed as it does on Ubuntu 24.04 and the setting is on; `""` otherwise. */
export function likelyCause(said: string, restricted: string): string {
  if (restricted.trim() !== "1" || !/^bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted$/.test(said)) return ""
  return ". The likely cause: AppArmor restricts user namespaces here (kernel.apparmor_restrict_unprivileged_userns is 1), and bwrap has no profile that allows them. An administrator can add one: https://documentation.ubuntu.com/release-notes/24.04/ and docs/getting-started.md"
}

function restriction(): string {
  try {
    return readFileSync(RESTRICTED, "utf8")
  } catch {
    return ""
  }
}

/** The lines of a `/proc/<process>/mountinfo`: the device of each file system, and where it is mounted. */
const mountsOf = (lines: readonly string[]): readonly { readonly device: string; readonly at: string }[] =>
  lines.map((line) => line.split(" ")).filter((fields) => fields.length > 6).map((fields) => ({
    device: fields[2]!, at: fields[4]!.replaceAll(/\\([0-7]{3})/g, (_, octal: string) => String.fromCharCode(Number.parseInt(octal, 8))),
  }))

/** `null`, or what the wall does not hold. Everything but the one right answer is a refusal. */
function probe(wall: Wall, reads: readonly string[], own: string, sh: string, run: WallRequest["run"], calls: readonly ForbiddenCall[]): string | null {
  const name = `.${own.split("/").at(-1)!}`
  const { exit, output } = run(wall.start(sh, ["-c", probeOf(calls), "tsl-wall-probe", name, own, ...reads], { cwd: own, writes: [own] }))
  const lines = output.trim().split("\n")
  const written = reads.filter((dir) => isThere(join(dir, name)))
  for (const dir of written) rmSync(join(dir, name), { force: true })
  if (exit !== 0 || lines.pop() !== "whole") {
    const said = (lines.at(-1) ?? "").slice(0, 300)
    return `the system refused it (exit code ${exit}): ${said}${likelyCause(said, restriction())}`
  }
  if (written.length > 0 || lines.some((line) => line.startsWith("wrote "))) return "a folder that is only read could be written behind it"
  if (!lines.includes("mine") || !isThere(join(own, name))) return "the folder that it may write could not be written"
  for (const ns of NAMESPACES) {
    const theirs = lines.find((line) => line.startsWith(`ns ${ns} `))?.slice(`ns ${ns} `.length) ?? ""
    if (!/^\w+:\[\d+\]$/.test(theirs) || theirs === readlinkSync(`/proc/self/ns/${ns}`)) return `the program behind it is not in a namespace of its own (${ns})`
  }
  if (!lines.includes("process 1")) return "the program behind it is not the first process there, so others could go on after its end"
  const outside = new Set(mountsOf(readFileSync("/proc/self/mountinfo", "utf8").split("\n")).map((each) => each.device))
  const behind = mountsOf(lines.filter((line) => line.startsWith("mount ")).map((line) => line.slice("mount ".length)))
  if (!behind.some((each) => each.at === "/")) return "it cannot be told what is mounted behind it"
  const given = [...SYSTEM, ...reads, own, "/proc", "/dev"]
  const other = behind.find(({ at, device }) =>
    // What bwrap makes is new and empty. A file system that is mounted outside too can hold files of the user.
    ["/", ...MADE].includes(at) ? outside.has(device) : !given.some((each) => at === each || at.startsWith(`${each}/`)))
  if (other !== undefined) return `${other.at} was seen behind it`
  // What is tried is what we claim: whose filter refuses a call does not matter, and that there is one more filter says nothing.
  for (const [i, { name: call, old }] of calls.entries()) {
    const at = lines.findIndex((line) => line.startsWith(`call ${i} `))
    const said = lines[at]?.slice(`call ${i} `.length)
    if (said === `${NOT_PERMITTED}` || (old && said === `${STOPPED}` && lines[at - 1] === AT_THE_CALL)) continue
    if (said === `${ANSWERED}`) return `the calls to the keyrings of the kernel are not refused behind it (${call})`
    return `it could not be tried whether the calls to the keyrings of the kernel are refused behind it (${call}: exit code ${said ?? "unknown"})`
  }
  return null
}
