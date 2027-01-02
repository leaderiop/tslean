import { lstat, readdir, rmdir, unlink } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, dirname, join } from "node:path"
import { clearInterval, setInterval } from "node:timers"
import { afterAll } from "vitest"

/**
 * How a test file removes the folders that it made (T-P6-872).
 *
 * The 120 s that vitest gives a hook say nothing about a removal. A synchronous one blocks the process, so its limit is looked at only when it has ended: the limit
 * finds nothing that hangs, and turns a file with green rows red when the disk was busy. So no clock of vitest stands over a removal here. It is reported when it
 * fails, and when nothing more went away between two looks, `STILL_MS` apart: after one to two times as long. That is not told by processor time, as `runCommand` tells
 * it: a removal waits for the disk, and uses almost none.
 */
export const STILL_MS = 100_000

/** The folder that `runAlone` of scripts/lib/test-record.mjs makes for one test file (`MEASURE`). That one removes it whole when the file has ended, green, red or
 * stopped, and the next run removes that of a killed one (`clearRuns`). A file that removes its own folders there does the work twice, and a recorder stops it at each name. */
const OF_ONE_FILE = /^tm\d+-[A-Za-z0-9]{6}$/
export const goesWithTheRun = (temporary = tmpdir()) => OF_ONE_FILE.test(basename(dirname(temporary)))

/** Removes what `folders` gives when the calling test file ends, or the `describe` around the call. A run of one test file does it itself; in a run of many it would pile
 * up to the end, so there each file removes its own. */
export function removeAtEnd(folders) {
  afterAll(async () => {
    const places = folders() // also where nothing is removed here: a file unlocks its folders in it, and the run has to be able to remove them
    if (!goesWithTheRun()) await removed(places)
  }, 0) // without a limit of vitest: `removed` sees what stands still
}

const DISK = { lstat, readdir, rmdir, unlink }
const byTheClock = (stillMs) => (look) => {
  const beat = setInterval(look, stillMs)
  return () => clearInterval(beat)
}

/** Removes each of `places` with all that is in it, also when one before it failed. What is not there is no error; a link is removed, not followed. `disk` and `beats`, which
 * calls what it is given once in each `stillMs` and answers how to end that, are for the tests. */
export async function removed(places, { stillMs = STILL_MS, disk = DISK, beats = byTheClock(stillMs) } = {}) {
  const failures = []
  for (const place of places) {
    try {
      await removeWatched(place, stillMs, { ...DISK, ...disk }, beats)
    } catch (error) {
      failures.push(error.message)
    }
  }
  if (failures.length > 0) throw new Error(`temporary files of this test file are left:\n${failures.join("\n")}`)
}

async function removeWatched(place, stillMs, disk, beats) {
  let count = 0
  let at = place
  let isGivenUp = false
  /** One call of the disk; `null` when what it names has gone. */
  const step = async (name, call) => {
    if (isGivenUp) throw new Error("given up")
    at = name
    try {
      return await call(name)
    } catch (error) {
      if (error.code === "ENOENT") return null
      throw error
    } finally {
      count++
    }
  }
  const remove = async (name, isFolder) => {
    if (!isFolder) return void (await step(name, disk.unlink))
    const entries = (await step(name, (folder) => disk.readdir(folder, { withFileTypes: true }))) ?? []
    for (const entry of entries) await remove(join(name, entry.name), entry.isDirectory())
    await step(name, disk.rmdir)
  }
  let endWatch
  const still = new Promise((_, fail) => {
    let before = -1
    endWatch = beats(() => {
      if (count === before) fail(new Error(`the removal of ${place} stood still for ${stillMs / 1000} s at ${at}, after ${count} steps`))
      before = count
    })
  })
  try {
    await Promise.race([still, step(place, disk.lstat).then((found) => found && remove(place, found.isDirectory()))])
  } finally {
    isGivenUp = true
    endWatch()
  }
}
