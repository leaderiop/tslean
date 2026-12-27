import { spawn } from "node:child_process"

/** Helper programs end with the process that started them (T-P6-391): also when it is killed with SIGKILL, and also
 * while they compute. This file is kept twice, byte for byte (`packages/drt/src/` and `packages/cli/src/lean/`): the
 * Lean module is a leaf (D-12 L2) and `drt` may not import it; tests/helper-watch-copy.test.ts compares the two.
 *
 * One small shell per process (per thread, where threads start helpers) waits on a pipe whose other end only this
 * process holds. The system closes that end when the process is gone, whatever ended it, and the shell then kills every
 * helper still on its list, with all its descendants. It leads a session of its own, so what kills the group of this
 * process does not kill it. It sleeps in `read`, and a request to a helper never involves it. */

/** `+ <pid>` puts a helper on the list, `- <pid>` takes it off. At the end every helper is stopped before its children
 * are listed, so that none starts another one meanwhile; what is left of its process group, if it led one, follows.
 * A descendant whose own parent ended before is no longer in the tree: it ends only when it is in that group.
 * Linux names the children of a stopped process; elsewhere they are looked for among all processes of the machine. */
const WATCHDOG = `PATH="$PATH:/usr/bin:/bin"
live=" "
while read -r op pid; do
  case $op in
    +) live="$live$pid " ;;
    -) case $live in *" $pid "*) live="\${live%% $pid *} \${live#* $pid }" ;; esac ;;
  esac
done
tree=""
children() {
  if [ -e "/proc/$$/task/$$/children" ]; then cat "/proc/$1/task/"*"/children"
  else ps -A -o pid= -o ppid= | while read -r pid parent; do [ "$parent" = "$1" ] && echo "$pid"; done; fi
}
stop() {
  kill -s STOP "$1" || return 0
  tree="$tree $1"
  for child in $(children "$1"); do stop "$child"; done
}
for pid in $live; do stop "$pid"; done
[ -z "$tree" ] || kill -s KILL $tree
for pid in $live; do kill -s KILL -- "-$pid"; done`

interface Watchdog {
  readonly stdin: {
    write(text: string): boolean
    on(event: "error", listener: () => void): void
    /** Node's own handle: the only way to hand the pipe to a `spawnSync`, which takes numbers, not streams. */
    readonly _handle?: { readonly fd?: number } | null
  }
  on(event: "error" | "exit", listener: () => void): void
  unref(): void
}
const start = spawn as unknown as (command: string, args: readonly string[], options: { readonly cwd: string; readonly detached: true; readonly stdio: readonly ["pipe", "ignore", "ignore"] }) => Watchdog
const host = (globalThis as unknown as { readonly process: { readonly platform: string; kill(pid: number, signal: string): void } }).process

let current: { readonly dog: Watchdog; readonly fd: number } | null = null

/** The watchdog of this process, started at the first call. `null` where there is none (Windows, no `/bin/sh`): helpers
 * then run unwatched, as they did before. */
function watchdog(): { readonly dog: Watchdog; readonly fd: number } | null {
  if (current !== null || host.platform === "win32") return current
  const dog = start("/bin/sh", ["-c", WATCHDOG, "tsl-helper-watch"], { cwd: "/", detached: true, stdio: ["pipe", "ignore", "ignore"] })
  // One that somebody killed is replaced at the next start of a helper.
  const lost = (): void => {
    if (current?.dog === dog) current = null
  }
  dog.on("error", lost)
  dog.on("exit", lost)
  dog.stdin.on("error", lost)
  // It never keeps this process alive.
  dog.unref()
  const fd = dog.stdin._handle?.fd
  if (fd === undefined || fd < 0) return null
  current = { dog, fd }
  return current
}

/** The process group `pid` leads gets `signal`; nothing happens when it leads none or the group is gone. */
export function killGroup(pid: number, signal: "SIGTERM" | "SIGKILL"): void {
  try {
    host.kill(-pid, signal)
  } catch {
    // already gone
  }
}

/** Put a helper that was just started on the list (`undefined`: it could not be started). Call it before the helper gets
 * its first work: one without work ends by itself when its input closes. */
export function helperStarted(pid: number | undefined): void {
  if (pid !== undefined) watchdog()?.dog.stdin.write(`+ ${pid}\n`)
}

/** Call it when the helper has ended: what it left in its process group is killed, and its number, which the system may
 * give to another program, leaves the list. */
export function helperEnded(pid: number | undefined): void {
  if (pid === undefined || pid === 0) return
  killGroup(pid, "SIGKILL")
  current?.dog.stdin.write(`- ${pid}\n`)
}

/** How to start a program that is on the list before its first instruction: for one that works without being asked, and
 * for `spawnSync`, whose caller learns the pid too late. `fd` is what the child gets as its descriptor 3. The shell puts
 * its own pid on the list and then becomes the program, so there is no extra process; the handler of PIPE (a lost
 * watchdog) is gone after `exec`. A program that cannot be started ends with 126 or 127. `null`: no watchdog. */
export function watchedCommand(command: string, args: readonly string[]): { readonly command: string; readonly args: readonly string[]; readonly fd: number } | null {
  const watch = watchdog()
  return watch === null ? null : { command: "/bin/sh", args: ["-c", `trap : PIPE; echo "+ $$" 2>/dev/null >&3; exec 3>&- "$@"`, "sh", command, ...args], fd: watch.fd }
}
