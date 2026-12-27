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
 * - What: Node takes an entry for a file when the length and the CRC-32 of the source are those of the entry; it does not compare the text. So a
 *   file edited in place, while this process runs, to a text with both the same would get its old code: by chance once in 4 billion such
 *   edits, and accepted. An entry that is damaged is none, and another version of Node looks in another folder. No value and no state of a
 *   program is in it.
 * - Until when: the last runner that uses it is closed, or the process exits by itself. A signal runs no exit handler: the commands drop it in their
 *   own handler of SIGINT and SIGTERM (`installInterruptCleanup`), and a shard of `drt --jobs`, which its parent kills, has it in the
 *   directory that the parent removes. After a SIGKILL, or a signal in another program that uses the runner, it stays for the system's own
 *   cleaning, and nothing reads it again.
 * - When it cannot be made or written, each worker compiles for itself, as without it. */

let directory: string | null = null
let parent: string | null = null
const users = new Set<object>()

/** Makes the directory in `dir`, which exists and which somebody else removes, instead of the system's temporary directory. */
export function keepCompileCacheIn(dir: string): void {
  parent = dir
}

/** Removes the directory now, whoever uses it: the process is ending. */
export function dropCompileCache(): void {
  const dir = directory
  directory = null
  try {
    if (dir !== null) rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 10 })
  } catch {
    // a worker that is ending still writes there: the rest is left to the system
  }
}

/** The directory, kept until `user` releases it; `null` when none can be made. */
export function holdCompileCache(user: object): string | null {
  if (directory === null) {
    try {
      directory = mkdtempSync(join(parent ?? tmpdir(), "tsl-runner-"))
      process.on("exit", dropCompileCache)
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
  dropCompileCache()
  process.removeListener("exit", dropCompileCache)
}
