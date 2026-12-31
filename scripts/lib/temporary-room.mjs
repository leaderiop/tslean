/**
 * Is there room for temporary files (T-P6-482), and what clears up after a run (T-P6-707)?
 *
 * A file system can run out of space, or of entries: a tmpfs has a fixed number of files it can hold. Either way every program that writes there
 * fails, with "No space left on device" somewhere in the output of a test that looks red. So a check does not start.
 */
import { spawnSync } from "node:child_process"
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statfsSync } from "node:fs"
import os from "node:os"
import path from "node:path"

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

/** Below this share, or three times the space that is enough, the gate says who holds it: a run may still take what is left. */
const SOON_SHARE = 0.15

/** The three kinds of folders in `folder` that hold the most, by `du` and its options; the ends that make a name unique are left out. */
function holders(folder, options, unit) {
  const { stdout } = spawnSync("du", ["-x", "-a", "-d1", ...options, folder], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL", maxBuffer: 2 ** 28 })
  const kinds = new Map()
  for (const line of (stdout ?? "").split("\n")) {
    const [, size, place] = /^(\d+)\t(.*)$/.exec(line) ?? []
    if (place === undefined || path.resolve(place) === path.resolve(folder)) continue
    const kind = path.basename(place).replace(/[-.][^-.]*$/, "") || path.basename(place)
    const { held, count } = kinds.get(kind) ?? { held: 0, count: 0 }
    kinds.set(kind, { held: held + Number(size), count: count + 1, name: path.basename(place) })
  }
  const most = [...kinds].sort(([, a], [, b]) => b.held - a.held).slice(0, 3)
  return most.length === 0 ? "who holds them could not be read" : `the most: ${most.map(([kind, { held, count, name }]) => `${count > 1 ? `${kind}* (${count})` : name} ${unit(held)}`).join(", ")}`
}

/**
 * One line when less than 15 % of the entries or of the space (or 15 GiB) is free, or null. It stops nothing; what cannot be told is left to `noRoom`.
 * @param {{ folders?: readonly string[], statfs?: (folder: string) => { bsize: number, blocks: number, bavail: number, files: number, ffree: number }, held?: (folder: string, options: string[], unit: (size: number) => string) => string }} [options]
 * @returns {string | null}
 */
export function littleRoom({ folders = [os.tmpdir(), "/tmp"], statfs = statfsSync, held = holders } = {}) {
  for (const folder of new Set(folders)) {
    let stats
    try {
      stats = statfs(folder)
    } catch {
      continue
    }
    const { bsize, blocks, bavail, files, ffree } = stats
    const [free, whole] = [bavail, blocks].map((count) => (count * bsize) / 2 ** 30)
    if (files > 0 && ffree / files < SOON_SHARE) return `${folder} fills up: ${percent(ffree, files)} of its file entries are left, and below ${MIN_FREE_SHARE * 100} % nothing starts; ${held(folder, ["--inodes"], (count) => `${count}`)}`
    if (free < Math.min(3 * ENOUGH_GIB, whole * SOON_SHARE)) return `${folder} fills up: ${free.toFixed(1)} of ${whole.toFixed(1)} GiB are free; ${held(folder, ["-k"], (kib) => `${(kib / 2 ** 20).toFixed(1)} GiB`)}`
  }
  return null
}

// --- the folder of a run ------------------------------------------------------

/** The folder of a plain run of vitest. Short: the path of a local socket has room for 108 characters. */
const RUN = "tr"
/** The folders whose name says whose they are: of a plain run, of a test file that runs alone (`MEASURE` in test-record.mjs), and that one's name before T-P6-699.
 * Whole, with the six letters of `mkdtemp`: a folder of the user can be called `tr2024-notes`. */
const OF_A_RUN = /^(?:tr|tm|tsl-measure-)(\d+)-[A-Za-z0-9]{6}$/
/** The folder that scripts/run-check.mjs makes for a check, and removes. */
const OF_A_CHECK = /^check-\d+$/
/** In the folder of a run: the temporary files, without which it is not taken for one; in that of a plain run also the list of `goesWithRun`. */
const [FILES, LIST] = ["t", "beside"]
/** The name of a folder that vitest makes for itself. */
const OF_VITEST = /^[\w-]{21}$/

/** The folders where runs of others lie: /tmp, and that of this tree. Only the start of a real run clears there, no test and nothing that a test starts. */
const REAL = ["/tmp", path.resolve(import.meta.dirname, "../../.tmp")]
const real = (folder) => (existsSync(folder) ? realpathSync(folder) : path.resolve(folder))
const mayClear = (folder) => process.env.VITEST_WORKER_ID === undefined || !REAL.some((one) => real(one) === real(folder))

/**
 * The processes of the machine: the numbers that live, each also with those that it has in a container, and for those of this user what tells where they work.
 * Null where not all of it can be told: in a container, on a system without /proc, or after any error that is not the end of a process.
 */
function living() {
  try {
    return readLiving()
  } catch {
    return null
  }
}

function readLiving() {
  if (readlinkSync("/proc/self/ns/pid") !== "pid:[4026531836]") return null
  readFileSync("/proc/1/status") // a system can hide the processes of others
  const numbers = new Set()
  const mine = []
  const user = process.getuid()
  // Seconds since 1970, by the clock that gives a new file its time. Not `Date`: a measurement of test-record.mjs moves that by 1000 days, in the programs that a
  // test starts too, and then the folder of every live run looked old.
  const booted = Number(/^btime (\d+)$/m.exec(readFileSync("/proc/stat", "utf8"))?.[1])
  for (const name of readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue
    const of = (file) => readFileSync(`/proc/${name}/${file}`, "latin1")
    numbers.add(Number(name))
    try {
      const status = of("status")
      for (const number of /^NSpid:(.*)$/m.exec(status)[1].trim().split(/\s+/)) numbers.add(Number(number))
      if (Number(/^Uid:\s+(\d+)/m.exec(status)[1]) !== user) continue
      const stat = of("stat")
      const began = booted + Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]) / 100
      let works = null
      try {
        works = `${of("environ")}\0${of("cmdline")}\0${readlinkSync(`/proc/${name}/cwd`)}`
      } catch (error) {
        if (error.code !== "EACCES" && error.code !== "EPERM") throw error
      }
      mine.push({ began, works })
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ESRCH") throw error // it has ended
    }
  }
  return { numbers, mine, booted, now: booted + Number(readFileSync("/proc/uptime", "utf8").split(" ")[0]) }
}

/**
 * Is it certain that nobody uses this folder? In any doubt it is not: a folder that stays costs little, one of a live run costs that run. Made since the machine
 * started, by its own time; and no process of this user names it or works in it, nor one that cannot be asked and began after it.
 */
function isLeft(place, { mine, booted, now }) {
  const born = lstatSync(place).birthtimeMs / 1000
  // `booted` is a whole second, so the two can be one apart.
  if (!(born > booted + 1 && born < now + 2)) return false
  const name = path.basename(place)
  return mine.every(({ began, works }) => (works === null ? began < born - 1 : !works.includes(name)))
}

/** Opens `folder` and every folder in it that is of this user; a link is not followed. A test can leave one that is read-only, an overlay one that nobody may read
 * (`work/work`), and then nothing in it can be removed. */
function openAll(folder) {
  if (!isOurs(folder)) return
  chmodSync(folder, 0o700)
  for (const entry of readdirSync(folder, { withFileTypes: true })) if (entry.isDirectory()) openAll(path.join(folder, entry.name))
}

function remove(folder) {
  try {
    openAll(folder)
  } catch (error) {
    if (error.code !== "ENOENT") throw error // another run clears it too
  }
  rmSync(folder, { recursive: true, force: true, maxRetries: 3 })
}

/** Is it a folder of this user? */
const isOurs = (place) => {
  const stat = lstatSync(place, { throwIfNoEntry: false })
  return stat !== undefined && stat.isDirectory() && stat.uid === process.getuid()
}

/** Removes the folder of a run, and first what its list names: when this one is killed, the list is still there. */
function removeRun(folder, sure = () => true) {
  const list = path.join(folder, LIST)
  for (const name of existsSync(list) ? readFileSync(list, "utf8").split("\n") : []) {
    const place = path.join(path.dirname(folder), name)
    if (OF_VITEST.test(name) && isOurs(place) && sure(place)) remove(place)
  }
  remove(folder)
}

/**
 * Removes what killed runs of this user left in `folder`: only what has the name of a run whose number lives nowhere, and only what is certain (`isLeft`). What
 * cannot be removed is named and stays: clearing up is never a reason to run without keys. On 2026-12-30 one such folder made every suite of a landing run whole,
 * without a record (T-P6-709).
 */
export function clearRuns(folder, log) {
  if (!mayClear(folder)) throw new Error(`a test does not clear ${folder}: live runs of others are there`)
  const places = (existsSync(folder) ? readdirSync(folder) : []).filter((name) => OF_A_RUN.test(name)).map((name) => path.join(folder, name))
  if (places.length === 0) return
  const processes = living()
  if (processes === null) return
  for (const left of places) {
    const pid = Number(OF_A_RUN.exec(path.basename(left))[1])
    try {
      if (pid > 0 && !processes.numbers.has(pid) && isOurs(left) && isOurs(path.join(left, FILES)) && isLeft(left, processes)) removeRun(left, (place) => isLeft(place, processes))
    } catch (error) {
      if (error.code !== "ENOENT") log(`what a killed run left cannot be removed and stays: ${left}: ${error.message}`)
    }
  }
}

/**
 * Gives this process a temporary folder of its own (`TMPDIR`), and removes what killed runs left beside it and, at the start of a real run, in /tmp. Returns what
 * removes it, or undefined when the process is in the folder of a run already, which goes with that one.
 */
export function ownFolder(log = (line) => console.error(`temporary files: ${line}`)) {
  const base = os.tmpdir()
  if (path.resolve(base).split(path.sep).some((part) => OF_A_RUN.test(part) || OF_A_CHECK.test(part)) || living() === null) return undefined
  for (const folder of new Set([base, "/tmp"])) if (mayClear(folder)) clearRuns(folder, log)
  const before = process.env.TMPDIR
  const own = realpathSync(mkdtempSync(path.join(os.tmpdir(), `${RUN}${process.pid}-`)))
  process.env.TMPDIR = path.join(own, FILES)
  mkdirSync(process.env.TMPDIR)
  return () => {
    if (before === undefined) delete process.env.TMPDIR
    else process.env.TMPDIR = before
    try {
      removeRun(own)
    } catch (error) {
      log(`the next run removes ${own}: ${error.message}`)
    }
  }
}

/** Vitest names its own folders before anyone can say where. They lie beside that of the run, their names say nothing, and a killed run leaves them: they go with it. */
export function goesWithRun(places) {
  const own = path.dirname(os.tmpdir())
  if (!path.basename(own).startsWith(`${RUN}${process.pid}-`)) return
  const names = places.filter((place) => typeof place === "string" && path.resolve(path.dirname(place)) === path.dirname(own)).map((place) => `${path.basename(place)}\n`)
  appendFileSync(path.join(own, LIST), names.join(""))
}
