import { callsOver, findProgram, host, killGroup } from "./adapter.ts"
import type { Guard, LeanStarter } from "./adapter.ts"
import type { LakeBinary } from "./discovery.ts"

/** The second door of the Lean toolchain module (T-P6-415), for who starts Lean, waits, and reads the answer: the probes of the
 * translator's tests. A test file runs again when anything it loads has changed, and 270 of them come through here. So this
 * door loads neither the watchdog nor the audit, the introspection, the scan or the recorded adapter; `check-lean-seam.mjs`
 * (L6) holds the list of what it may load. Everything else goes through `index.ts`. */
export { LeanToolchainError, LeanToolchainTimeout } from "./adapter.ts"
export type { LeanDiagnostic, LeanProgram, LeanRun, LeanStarter } from "./adapter.ts"
export { resolveLake, LeanToolchainMissing } from "./discovery.ts"
export type { LakeBinary } from "./discovery.ts"
export { readLakefile } from "./lakefile.ts"
export type { Lakefile } from "./lakefile.ts"

/** How long lake may go on after the limit of the caller, in seconds: then nobody is left who waits for it. */
const SPARE_S = 5

/** The shell that leads the process group of the call, with lake as its child. On SIGTERM it kills the whole group, also what ignores
 * SIGTERM. Beside lake it starts a second shell that does the same after the limit, whoever is left, also when the first one is gone.
 * When lake ends, so does what it left in the group (with its output still open, the caller would wait for that), and the second shell
 * with its `sleep`. No `timeout` stands here: when it leads the group, it gets that signal too, and only GNU's answers with the code of
 * its child then; the one of Ubuntu 26.04 (uutils) answers 143 (T-P6-516). The shell exits with lake's code, and
 * with 128 + n for a lake that signal n ended; a code above 128 is no answer, and the call throws (`adapter.ts`). What calls
 * `setsid` leaves the group and is not ended, here as under the watchdog of `index.ts`. */
const LEAD = `trap 'kill -s KILL 0' TERM
sleep=$1 limit=$2
shift 2
("$sleep" "$limit" && kill -s KILL 0) </dev/null >/dev/null 2>&1 &
"$@" &
wait $!
code=$?
trap '' TERM
kill -s TERM 0
exit $code`

/** The two programs of Linux that replace the watchdog, or `null` where one of them is missing. */
function programs(): readonly [string, string] | null {
  const [setpriv, sleep] = [findProgram("setpriv"), findProgram("sleep")]
  return setpriv === null || sleep === null ? null : [setpriv, sleep]
}

/** Lake with a time limit. The kernel sends SIGTERM to the shell of {@link LEAD} when the thread that started it is gone, whatever ended
 * that, and the shell ends the group. The group also ends a little after `timeoutMs`, whoever is left. Where these programs are missing
 * (no Linux), lake starts plainly and only the limit of the caller holds, as before T-P6-391. The limit is not optional: without one a blocking call would lead no group of its own. */
export function boundedToolchain(lake: LakeBinary, options: { readonly timeoutMs: number; readonly maxBuffer?: number }): LeanStarter {
  const guard: Guard = {
    start(command, args) {
      const found = host.platform === "linux" ? programs() : null
      if (found === null) return null
      const [setpriv, sleep] = found
      return { command: setpriv, args: ["--pdeathsig", "TERM", "/bin/sh", "-c", LEAD, "tsl-lean-start", sleep, String(Math.ceil(options.timeoutMs / 1000) + SPARE_S), command, ...args] }
    },
    ended(pid) {
      if (pid !== undefined && pid !== 0) killGroup(pid, "SIGKILL")
    },
  }
  return callsOver(guard, lake, options).starter
}
