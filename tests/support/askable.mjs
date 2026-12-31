/**
 * Imported for its effect: here a process of the machine that refuses to be asked looks like one that has ended (T-P6-707). `clearRuns` of temporary-room.mjs leaves a
 * folder when such a process began after it. That is right for a real run, and in a test it is chance: a program that `systemd --user` starts refuses for its first
 * milliseconds, and under the tracer of a record run every process outside refuses. The row for that case makes such a process itself.
 *
 * With `isolate: false` the changed `fs` stays for the next test files of the same worker: a reader of `environ`, `cmdline` or `cwd` there that has to tell a refusal
 * (EACCES) from the end of a process (ENOENT) cannot. None does today.
 */
import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"

for (const name of ["readFileSync", "readlinkSync"]) {
  const read = fs[name]
  fs[name] = (file, ...rest) => {
    try {
      return read(file, ...rest)
    } catch (error) {
      if (typeof file === "string" && /^\/proc\/\d+\/(?:environ|cmdline|cwd)$/.test(file) && ["EACCES", "EPERM"].includes(error.code)) error.code = "ENOENT"
      throw error
    }
  }
}
syncBuiltinESMExports()
