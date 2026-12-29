import { lstatSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { findProgram, onLinux } from "./adapter.ts"

/** Where a build behind the wall finds the toolchain. */
export const TOOLCHAIN = "/w/lean"

/** What Lake is told by its environment there. A kept library is found again by it too (`walled-build.ts`). */
export const LAKE_ENV = { PATH: `${TOOLCHAIN}/bin:/usr/bin:/bin`, LAKE_ARTIFACT_CACHE: "false" }

/** A wall around code that is not ours (T-P6-472). To build a proof library runs its code, and to read its compiled files
 * follows its pointers; both run behind this wall.
 *
 * What is behind it sees the programs of the system and the folders it is given, and no other file. It can write only into
 * the folders that a call names, and into a `/tmp` that is gone afterwards. It has no network, no `/run` with the services
 * of the system and of the user, no keyring of the kernel, and no environment but the one it is given. No process of it is
 * left when the call returns: it is the first one of its namespace itself, and the system tells its end once all the others are gone.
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
/** The environment of the program that builds the wall. */
const OUTSIDE = { PATH: "/usr/bin:/bin" }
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

/** Hands the filter over as descriptor 9 and the arguments of the wall as descriptor 8, and closes what the caller has open besides. The
 * program behind the wall reads its command line in `/proc/1/cmdline`, and that names no folder of the user then. */
const WITH_FILTER = 'exec 9<"$1" 8<"$2" 3>&- 4>&-; shift 2; exec "$@"'

/** What the program behind the wall can say of itself: whether it can write into each folder that is only read and into the
 * one that it may write, what is mounted there, its number and namespaces, and whether calls are filtered. No name of a folder is read:
 * whatever lies beside our folders at that time would be an input of each test that starts a wall. */
const PROBE = `name=$1; mine=$2; shift 2
for dir in "$@"; do (: > "$dir/$name") 2>/dev/null && echo "wrote $dir"; done
(: > "$mine/$name") 2>/dev/null && echo "mine"
while read -r mount; do printf 'mount %s\\n' "$mount"; done < /proc/self/mountinfo
echo "process $$"
for ns in ${NAMESPACES.join(" ")}; do echo "ns $ns $(readlink "/proc/self/ns/$ns")"; done
while read -r key value; do case "$key" in Seccomp*) echo "filter $key $value";; esac; done < /proc/self/status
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
  const reads = real(asked.filter((dir) => statSync(dir, { throwIfNoEntry: false }) !== undefined))
  const own = realpathSync(mkdtempSync(join(tmpdir(), "tsl-wall-")))
  const filter = join(own, "filter")
  writeFileSync(filter, filterBytes())
  let calls = 0
  /** The arguments of `bwrap` for one call. `--as-pid-1`: otherwise a process of bwrap is the first one behind the wall. It shows its
   * environment, with the folder where it was started, and bwrap tells the end of the program while others still write. */
  const argsOf = (given: Readonly<Record<string, string>>, placed: readonly Place[], cwd: string): readonly string[] => [
    "--unshare-all", "--as-pid-1", "--die-with-parent", "--new-session", "--clearenv", "--seccomp", "9",
    ...Object.entries(given).flatMap(([name, value]) => ["--setenv", name, value]),
    ...SYSTEM.flatMap((path) => ["--ro-bind-try", path, path]),
    // The names of the keys that the kernel holds for the user are in /proc/keys.
    "--proc", "/proc", "--ro-bind-try", "/dev/null", "/proc/keys", "--dev", "/dev", "--tmpfs", "/tmp", "--dir", HOME,
    ...placed.flatMap(({ from, to, writes }) => [writes === true ? "--bind" : "--ro-bind", from, to]),
    "--remount-ro", "/", "--chdir", cwd,
  ]
  const environment = (env: Readonly<Record<string, string>>): Readonly<Record<string, string>> => ({ PATH: "/usr/bin:/bin", HOME, TMPDIR: "/tmp", LANG: "C.UTF-8", ...env })
  const wall: Wall = {
    rules: JSON.stringify([argsOf(environment({}), [], ""), FILTER, WITH_FILTER]),
    start(command, args, { cwd, places, writes = [], reads: also = [], env = {} }) {
      const itself = (writes: boolean) => (path: string): Place => ({ from: path, to: path, writes })
      const placed = places?.map((each) => ({ ...each, from: realpathSync(each.from) })) ?? [...real([...reads, ...also]).map(itself(false)), ...real(writes).map(itself(true))]
      const list = join(own, `args-${(calls += 1)}`)
      writeFileSync(list, argsOf(environment(env), placed, places === undefined ? realpathSync(cwd) : cwd).map((each) => `${each}\0`).join(""), "utf8")
      return {
        path: sh,
        args: ["-c", WITH_FILTER, "tsl-wall", filter, list, bwrap, "--args", "8", "--", command, ...args],
        env: OUTSIDE,
      }
    },
    close: () => rmSync(own, { recursive: true, force: true }),
  }
  let refused: string | null
  try {
    refused = probe(wall, reads, own, sh, run)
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
function probe(wall: Wall, reads: readonly string[], own: string, sh: string, run: WallRequest["run"]): string | null {
  const name = `.${own.split("/").at(-1)!}`
  const { exit, output } = run(wall.start(sh, ["-c", PROBE, "tsl-wall-probe", name, own, ...reads], { cwd: own, writes: [own] }))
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
  const status = lines.join("\n").replaceAll(/^filter /gm, "")
  return moreFilters(readFileSync("/proc/self/status", "utf8"), status) ? null : "the calls to the keyrings of the kernel are not refused behind it"
}

/** Whether a program with the status `behind` has a filter of calls that this one, with the status `here`, does not have. That there is one
 * says nothing: a container, or who watches this program, can have put it on us, and everything we start has it too. */
export function moreFilters(here: string, behind: string): boolean {
  const [ours, theirs] = [here, behind].map((status) => {
    const field = (name: string): number => Number(new RegExp(`^${name}:\\s*(\\d+)\\s*$`, "m").exec(status)?.[1] ?? NaN)
    return { mode: field("Seccomp"), count: field("Seccomp_filters") }
  })
  if (theirs!.mode !== 2) return false
  // A kernel before 5.9 gives no number: then one is ours only when there was none before.
  return Number.isNaN(theirs!.count) ? ours!.mode === 0 : theirs!.count > ours!.count
}
