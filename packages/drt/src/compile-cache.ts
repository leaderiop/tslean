import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

/* The compile cache of the runner's workers (T-P6-405).
 *
 * Every worker imports the program anew, and most of what that costs is Node loading its type stripper to strip the same text once
 * more. Node keeps the stripped and compiled text of a file in a compile cache; here it is a directory of this process alone:
 *
 * - Where: `tsl-runner-<random>` in the system's temporary directory, for this user only. Never in the project, and never one that other runs
 *   share: what it answers for a file is the program under test.
 * - What: Node finds an entry by the content of the file, and compares it with the content again, and with a checksum of its own, when it reads one.
 *   A file that was edited has none, an entry that is damaged is none, and another version of Node looks in another folder. No value and no
 *   state of a program is in it.
 * - Until when: the last runner that uses it is closed, or the process exits. A process that is killed leaves it to the system's own cleaning; nothing
 *   reads it again.
 * - When it cannot be made or written, each worker compiles for itself, as without it. */

let directory: string | null = null
const users = new Set<object>()

function drop(): void {
  const dir = directory
  directory = null
  try {
    if (dir !== null) rmSync(dir, { recursive: true, force: true })
  } catch {
    // a worker that is ending still writes there: the rest is left to the system
  }
}

/** The directory, kept until `user` releases it; `null` when none can be made. */
export function holdCompileCache(user: object): string | null {
  if (directory === null) {
    try {
      directory = mkdtempSync(join(tmpdir(), "tsl-runner-"))
      process.on("exit", drop)
    } catch {
      return null
    }
  }
  users.add(user)
  return directory
}

/** `user` starts no worker any more. */
export function releaseCompileCache(user: object): void {
  if (!users.delete(user) || users.size > 0) return
  drop()
  process.removeListener("exit", drop)
}
