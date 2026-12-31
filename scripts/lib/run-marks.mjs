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

/** What both sides do. `suites` are the green records of whole suites with these files: `[{ key, folders, marks }]`. */
const markerOf = ({ run, marks, files, suites }) => ({
  mark(file, places = files[file] ?? []) {
    for (const { name } of places) mark(marks, name, run)
    for (const suite of suites) if (suite.folders.some((folder) => file.startsWith(folder))) mark(suite.marks, suite.key, run)
  },
  clear: (file) => (files[file] ?? []).forEach(({ name }) => unmark(marks, name, run)),
})

/** `places(file)` is what a mark on the file is placed on (`markable` of test-record.mjs), and `marks` where. */
export function marksFor({ root, files, marks, places, suites }) {
  const plan = { root, run: newRun(), marks, files: Object.fromEntries(files.map((file) => [file, places(file)])), suites }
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
  return {
    starts(file) {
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
