import { randomBytes } from "node:crypto"
import { rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"

/**
 * The time as the files in `dir` have it, which a new file there says, or `null` without that folder. The ages of files are measured with it and not with the
 * clock of the process: a recorded test has another date (`test-record-clock.mjs`), and all that is kept would be too old for it (T-P6-624).
 */
export function timeOfFiles(dir) {
  const probe = path.join(dir, `.time-${process.pid}-${randomBytes(4).toString("hex")}`)
  try {
    writeFileSync(probe, "")
    return statSync(probe).mtimeMs
  } catch (error) {
    if (error.code === "ENOENT") return null
    throw error
  } finally {
    rmSync(probe, { force: true })
  }
}
