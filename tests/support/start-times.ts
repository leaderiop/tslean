import { spawnSync } from "node:child_process"
import { chmodSync, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

/**
 * A `PATH` whose `ps` answers the same start time for every process, for a test whose subject is not the start time (T-P6-404). An owner record
 * of the queue holds the start time of its process (`processStart`, scripts/lib/check-slots.mjs), and `ps` counts it from the time the machine
 * was started, which it reads in the file that says how busy the machine is: such a test could never be answered from an earlier run. Every other
 * question goes to the real `ps`. `dir`: a folder of the test, for the stand-in.
 */
export function pathWithFixedStartTimes(dir: string, from = process.env["PATH"] ?? ""): string {
  const real = spawnSync("/bin/sh", ["-c", "command -v ps"], { encoding: "utf8", env: { PATH: from } }).stdout.trim()
  const bin = path.join(dir, "fixed-start-times")
  mkdirSync(bin, { recursive: true })
  writeFileSync(path.join(bin, "ps"), `#!/bin/sh
[ "$2" = "lstart=" ] || exec ${real} "$@"
kill -s 0 "$4" 2>/dev/null && echo "Thu Jan  1 00:00:00 1970"
`)
  chmodSync(path.join(bin, "ps"), 0o755)
  return `${bin}:${from}`
}
