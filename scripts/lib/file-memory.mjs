/**
 * Which test files may run beside each other, by the memory each took the last time (T-P6-587).
 *
 * A run gets a number of files at a time from the queue and a limit on its memory (memory-scope.mjs). The number alone let the four largest files of the cli suite meet: they take
 * 18 GiB and the limit is 16; whole suites were counted at 13.4 and 15.5. Such peaks are short, half of the time that suite holds 2.2 GiB. So the number stays, and only what does
 * not fit waits.
 *
 * All sizes are GiB. A size that nobody knows is that of the largest known file, and nothing while none is known: then only the number holds.
 */
import { readFileSync } from "node:fs"
import path from "node:path"

/** The share of its limit that a run may reach. */
const MOST_USED = 0.85

/**
 * The share of the limit that the known peaks leave free, so that a run stays below `MOST_USED`: not in the peaks are the runner with the files the kernel keeps for the run
 * (up to 1.1 GiB in a suite), the steps that run beside the tests of a full check, and a file that takes more than the last time.
 */
export const RESERVE = 1 / 4

/**
 * So many files may start before one that came first and does not fit. Then nothing starts before it, or it would run last and alone. Computed from the 982 files of a full check
 * (d465d2a17), 4 at a time in 12 GiB: 3510 s with 20, as without any rule; 3675 s with 8 and 3743 s with 1, since places stay empty while it waits.
 */
export const MOST_PASSED = 20

/** Vitest gets no smaller number than this: it is the least that vitest.config.ts takes, and a change there would end every kept result. */
export const LEAST_WORKERS = 4

/** What the files of a run may take together. `limit` is null when the run has none. */
export const roomOf = (limit) => (limit === null ? Infinity : limit * (1 - RESERVE))

/** May a file of size `own` start now, beside files of the sizes `running`? By itself any file may, also one that is larger than all the room: nothing waits for ever. */
export const fitsBeside = (running, own, room) => running.length === 0 || running.reduce((sum, one) => sum + one, own) <= room

/** The sizes of the files of a run. `learn` takes a peak in MiB, as a record holds it, or undefined. */
export function sizes() {
  const known = new Map()
  let largest = 0
  return {
    learn: (file, mib) => {
      if (mib === undefined) return
      known.set(file, mib / 1024)
      largest = Math.max(largest, mib / 1024)
    },
    of: (file) => known.get(file) ?? largest,
  }
}

/** How many files at a time a vitest may run that nobody can steer: `given`, or fewer when so many of the largest together would be above `MOST_USED` of the limit. */
export function workersFor(all, given, limit) {
  const largest = [...all].sort((a, b) => b - a)
  const room = limit === null ? Infinity : limit * MOST_USED
  let workers = given
  while (workers > LEAST_WORKERS && largest.slice(0, workers).reduce((sum, one) => sum + one, 0) > room) workers -= 1
  return workers
}

/** The place in `waiting` of the one that starts next, or -1 when none may now. `passed` of each before it goes up by one. */
export function nextOf(waiting, fits, mostPassed = MOST_PASSED) {
  for (const [at, one] of waiting.entries()) {
    if (fits(one.item)) {
      for (const before of waiting.slice(0, at)) before.passed += 1
      return at
    }
    if (one.passed >= mostPassed) return -1
  }
  return -1
}

/** The limit on the memory of the group that this process is in, or null: it has none, or nobody can tell. */
export function limitHere(membership = "/proc/self/cgroup", groups = "/sys/fs/cgroup") {
  try {
    const group = /^0::(.*)$/m.exec(readFileSync(membership, "utf8"))[1]
    const limit = Number(readFileSync(path.join(groups, group, "memory.max"), "utf8")) // without a limit it says "max"
    return limit > 0 ? limit / 2 ** 30 : null
  } catch {
    return null
  }
}
