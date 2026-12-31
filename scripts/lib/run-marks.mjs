/**
 * The marks that a run of vitest which reuses nothing places on the records of its test files (T-P6-589, `marks.mjs`). `marksFor` is the side of
 * the script that starts vitest (`test-reuse.mjs`), `markerIn` that of the reporter in the process of vitest (`live-reporter.mjs`): only there is
 * known when a file starts and ends. They share a folder, which the variable `MARKS` names.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { mark, newRun, unmark } from "./marks.mjs"

/** No test sees it. */
export const MARKS = "TSL_TEST_MARKS"
const PLAN = "plan.json"
const STRAY = "stray"
/** Where the workers of the run in `folder` write which files share a process. No test file has this name. */
export const mixOf = (folder) => path.join(folder, "mix.txt")

export const sameCounts = (a, b) => ["passed", "failed", "skipped"].every((state) => (a[state] ?? 0) === (b[state] ?? 0))

/** The file whose presence asks a part of the net to give way (scripts/net.mjs, T-P6-749). `run-check.mjs` alone reads the variable, and no child of it sees it. */
export const STOP = "TSL_NET_STOP"
/** Beside it: a test file or a check-step has begun. */
export const begunOf = (stop) => `${stop}.begun`
/** The check-steps that were green, a line each. */
export const doneOf = (stop) => `${stop}.done`
const GAVE_WAY = "gave-way"
const pidOf = (folder, file) => path.join(folder, `${encodeURIComponent(file)}.pid`)
const heldOf = (folder, file) => path.join(folder, `${encodeURIComponent(file)}.held`)
/** The reporter answers at once. */
const ANSWER_MS = 60_000

/** For the setup file of `file`, in a worker of the run whose `mixOf` is `mix`: waits until its marks are placed, or, held back, until the run has given way. */
export async function mayBegin(mix, file) {
  const folder = path.dirname(mix)
  const since = Date.now()
  writeFileSync(pidOf(folder, file), `${process.pid}`)
  while (!existsSync(path.join(folder, encodeURIComponent(file))) && !existsSync(path.join(folder, GAVE_WAY))) {
    if (Date.now() - since > ANSWER_MS && !existsSync(heldOf(folder, file))) throw new Error(`the marks of ${file} were not placed within ${ANSWER_MS / 1000} s (scripts/lib/live-reporter.mjs)`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return existsSync(path.join(folder, encodeURIComponent(file)))
}
const FIRST = "first"

/** What both sides do. `suites` are the green records of whole suites with these files: `[{ key, folders, marks }]`. */
const markerOf = ({ run, marks, files, suites }) => ({
  mark(file, places = files[file] ?? []) {
    for (const { name } of places) mark(marks, name, run)
    for (const suite of suites) if (suite.folders.some((folder) => file.startsWith(folder))) mark(suite.marks, suite.key, run)
  },
  clear: (file) => (files[file] ?? []).forEach(({ name }) => unmark(marks, name, run)),
})

/** `places(file)` is what a mark on the file is placed on (`markable` of test-record.mjs), and `marks` where. */
export function marksFor({ root, files, marks, places, suites, stop = null }) {
  const plan = { stop, root, run: newRun(), marks, files: Object.fromEntries(files.map((file) => [file, places(file)])), suites }
  const folder = mkdtempSync(path.join(os.tmpdir(), "tsl-marks-"))
  writeFileSync(path.join(folder, PLAN), JSON.stringify(plan))
  const marker = markerOf(plan)
  return {
    folder,
    clear: marker.clear,
    // The places again: another run may have measured the file since.
    markAgain: (again) => again.forEach((file) => marker.mark(file, places(file))),
    /** The files that vitest has started. */
    seen: () => files.filter((file) => existsSync(path.join(folder, encodeURIComponent(file)))),
    /** A line `<process> <file>` for each file that ran, in their order. */
    mix: () => (existsSync(mixOf(folder)) ? readFileSync(mixOf(folder), "utf8") : ""),
    /** Did the run stop before its end because it was asked to? Every file of `seen` has run whole then, and no other. */
    gaveWay: () => existsSync(path.join(folder, GAVE_WAY)),
    /** Was there an error that belongs to no file? */
    stray: () => existsSync(path.join(folder, STRAY)),
    end({ keepSuites }) {
      if (!keepSuites) for (const suite of suites) unmark(suite.marks, suite.key, plan.run)
      rmSync(folder, { recursive: true, force: true })
    },
  }
}

/**
 * For the run that `env` names, or null when it names none, or one of another worktree: `starts(file)`, before the file is loaded;
 * `ends(file, { green, counts })`; and `stray()`, for an error that belongs to no file: from then on nothing is cleared.
 */
export function markerIn(root, env = process.env) {
  const folder = env[MARKS]
  if (!folder) return null
  const plan = JSON.parse(readFileSync(path.join(folder, PLAN), "utf8"))
  if (plan.root !== root) return null
  const marker = markerOf(plan)
  let strays = false
  // A red file runs again alone with the same variables: that run is never cut short, or nobody would know what the file does.
  const isFirst = !existsSync(path.join(folder, FIRST))
  writeFileSync(path.join(folder, FIRST), "")
  return {
    mustStop: () => isFirst && plan.stop !== null && existsSync(plan.stop),
    holds: (file) => writeFileSync(heldOf(folder, file), ""),
    /** Has the process of `file`, which vitest has started at `since`, ended? One that has not said its number within the time of `mayBegin` counts as ended. */
    isGone(file, since) {
      const pid = existsSync(pidOf(folder, file)) ? Number(readFileSync(pidOf(folder, file), "utf8")) : 0
      if (!(pid > 0)) return Date.now() - since > ANSWER_MS
      try {
        process.kill(pid, 0)
      } catch (error) {
        return error.code === "ESRCH"
      }
      return false
    },
    gaveWay: () => writeFileSync(path.join(folder, GAVE_WAY), ""),
    starts(file) {
      if (plan.stop !== null) writeFileSync(begunOf(plan.stop), "")
      marker.mark(file)
      writeFileSync(path.join(folder, encodeURIComponent(file)), "")
    },
    ends(file, { green, counts }) {
      if (!strays && green && (plan.files[file] ?? []).every((place) => place.counts === null || sameCounts(place.counts, counts))) marker.clear(file)
    },
    stray() {
      strays = true
      writeFileSync(path.join(folder, STRAY), "")
    },
  }
}
