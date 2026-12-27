import { accessSync, constants } from "node:fs"
import { delimiter, join } from "node:path"
import { killGroup, toolchainOver } from "./adapter.ts"
import type { Guard, LeanToolchain } from "./adapter.ts"
import type { LakeBinary } from "./discovery.ts"

/** The second door of the Lean toolchain module (T-P6-415), for who starts Lean, waits, and reads the answer: the probes of the
 * translator's tests. A test file runs again when anything it loads has changed, and 270 of them come through here. So this
 * door loads neither the watchdog nor the audit, the introspection, the scan or the recorded adapter; `check-lean-seam.mjs`
 * (L6) holds the list of what it may load. Everything else goes through `index.ts`. */
export { LeanToolchainError, LeanToolchainTimeout } from "./adapter.ts"
export type { LeanDiagnostic, LeanProgram, LeanRun, LeanToolchain } from "./adapter.ts"
export { resolveLake, LeanToolchainMissing } from "./discovery.ts"
export type { LakeBinary } from "./discovery.ts"
export { readLakefile } from "./lakefile.ts"
export type { Lakefile } from "./lakefile.ts"

/** How long lake may go on after the limit of the caller, in seconds: then nobody is left who waits for it. */
const SPARE_S = 5

/** The shell between `timeout` and lake. On SIGTERM it kills the whole process group, also what ignores SIGTERM. When lake ends, so
 * does what it left in the group (with its output still open, the caller would wait for that). The shell exits with lake's code, and
 * with 128 + n for a lake that signal n ended; a code above 128 is no answer, and the call throws (`adapter.ts`). What calls
 * `setsid` leaves the group and is not ended, here as under the watchdog of `index.ts`. */
const LEAD = `trap 'kill -s KILL 0' TERM
"$@" &
wait $!
code=$?
trap '' TERM
kill -s TERM 0
exit $code`

/** The two programs of Linux that replace the watchdog, or `null` where one of them is missing. */
function programs(path: string | undefined): readonly [string, string] | null {
  const find = (name: string): string | undefined =>
    [...(path ?? "").split(delimiter), "/usr/bin", "/bin"].filter((dir) => dir !== "").map((dir) => join(dir, name)).find((file) => {
      try {
        accessSync(file, constants.X_OK)
        return true
      } catch {
        return false
      }
    })
  const [setpriv, timeout] = [find("setpriv"), find("timeout")]
  return setpriv === undefined || timeout === undefined ? null : [setpriv, timeout]
}

/** Lake with a time limit. The kernel sends SIGTERM to `timeout`, which leads the process group of the call, when the thread that
 * started it is gone, whatever ended it; `timeout` passes it on, and {@link LEAD} ends the group. `timeout` does the same a little
 * after `timeoutMs`, whoever is left. Where these programs are missing (no Linux), lake starts plainly and only the limit of the
 * caller holds, as before T-P6-391. The limit is not optional: without one a blocking call would lead no group of its own. */
export function boundedToolchain(lake: LakeBinary, options: { readonly timeoutMs: number; readonly maxBuffer?: number }): LeanToolchain {
  const guard: Guard = {
    start(command, args) {
      const found = host.platform === "linux" ? programs(host.env.PATH) : null
      if (found === null) return null
      const [setpriv, timeout] = found
      return { command: setpriv, args: ["--pdeathsig", "TERM", timeout, String(Math.ceil(options.timeoutMs / 1000) + SPARE_S), "/bin/sh", "-c", LEAD, "tsl-lean-start", command, ...args] }
    },
    ended(pid) {
      if (pid !== undefined && pid !== 0) killGroup(pid, "SIGKILL")
    },
  }
  return toolchainOver(guard, lake, options)
}
const host = (globalThis as unknown as { readonly process: { readonly platform: string; readonly env: Readonly<Record<string, string | undefined>> } }).process
