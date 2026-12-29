/**
 * Is there room for temporary files? (T-P6-482)
 *
 * A file system can run out of space, or of entries: a tmpfs has a fixed number of files it can hold. Either way every program that writes there
 * fails, with "No space left on device" somewhere in the output of a test that looks red. So a check does not start.
 */
import { statfsSync } from "node:fs"
import os from "node:os"

/** The share of the space and of the entries that has to be free. */
export const MIN_FREE_SHARE = 0.05
/** So much space is enough, however large the disk is: what scripts/run-check.mjs asks for too (`TSL_MIN_FREE_GB`). */
const ENOUGH_GIB = 5
/** The exit code of a run that did not start for this: that of scripts/run-check.mjs, and of no red test (vitest gives 1). */
export const NO_ROOM = 5

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)} %`

/** What is short in one folder, or null. Some file systems (btrfs) have no fixed number of entries and say 0 of 0. */
function shortIn(folder, statfs, minFree) {
  let stats
  try {
    stats = statfs(folder)
  } catch (error) {
    if (error.code === "ENOENT") return null // a system without /tmp
    throw error
  }
  const { bsize, blocks, bavail, files, ffree } = stats
  if (files > 0 && ffree / files < MIN_FREE_SHARE) return `${folder} has ${ffree} of ${files} file entries left (${percent(ffree, files)}; ${MIN_FREE_SHARE * 100} % are needed), whatever space is free. Find who holds them: find ${folder} -xdev | cut -d/ -f1-5 | sort | uniq -c | sort -rn | head`
  const [free, whole] = [bavail, blocks].map((count) => (count * bsize) / 2 ** 30)
  const needed = minFree ?? Math.min(ENOUGH_GIB, whole * MIN_FREE_SHARE)
  if (free < needed) return `${folder} has ${free.toFixed(1)} of ${whole.toFixed(1)} GiB free, and ${needed.toFixed(1)} GiB are needed. Find who holds it: du -xh --max-depth=3 ${folder} | sort -rh | head`
  return null
}

/**
 * What is short, or null. The folder of the run is not the only one: programs write to /tmp whatever TMPDIR says.
 * `TSL_MIN_FREE_GB` is another amount of space, as in scripts/run-check.mjs; 0 asks for none. When it cannot be told, that is the answer:
 * whoever asks starts nothing, and does not end like a red test.
 * @param {{ folders?: readonly string[], statfs?: (folder: string) => { bsize: number, blocks: number, bavail: number, files: number, ffree: number }, env?: Record<string, string | undefined> }} [options]
 * @returns {string | null}
 */
export function noRoom({ folders = [os.tmpdir(), "/tmp"], statfs = statfsSync, env = process.env } = {}) {
  const unknown = (why) => `it cannot be told whether there is room for temporary files, nothing was started: ${why}`
  const minFree = env.TSL_MIN_FREE_GB === undefined ? undefined : Number(env.TSL_MIN_FREE_GB)
  if (minFree !== undefined && !(minFree >= 0)) return unknown(`TSL_MIN_FREE_GB must be a number >= 0, got "${env.TSL_MIN_FREE_GB}"`)
  for (const folder of new Set(folders)) {
    try {
      const short = shortIn(folder, statfs, minFree)
      if (short !== null) return `no room for temporary files, nothing was started: ${short}`
    } catch (error) {
      return unknown(error.message)
    }
  }
  return null
}
