/**
 * The test files that were red for a real cause in a long check of a gate within the last 14 days (T-P6-885). Of the 484,000 s that gates spent in three days on heads with a real
 * red, 448,000 s were on heads where a long suite said so first. So a file that was red there goes into the first stage of its suite while its days last, and out again by itself.
 *
 * NOBODY KEEPS THIS LIST. The gate writes a line for each such file when a long check is red (`noteReds`), for all worktrees of the repository. What is missing or cannot be read
 * costs nothing but the earlier word: the stages are then as they were without it, and the log says so.
 *
 * THE FIRST STAGE GETS NO MORE THAN 3 MINUTES LONGER by it (`fitting`). Who does not fit runs first in the second stage, before all others, the likeliest red first. A file whose inputs
 * did not change has a record and runs in neither. What the first stage ran green the second one takes over, so no file runs twice.
 */
import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"

export const DAYS = 14
const DAY_MS = 24 * 3_600_000
/** What the first stage of a suite may take longer on the clock. */
export const EXTRA_MS = 180_000

const fileOf = (root) => path.resolve(root, execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd: root, encoding: "utf8" }).trim(), "tsl-red-before.jsonl")

const TIME_LIMIT = /timed out in \d+ ?ms|timed out after|time limit/i

/**
 * The test files that the log of a red check names as red for a real cause: red in vitest too, or alone on a quiet machine, and with one failure that is no time limit. One that was green
 * when it ran again is none: that was the load, or another run beside it.
 * @param {string} log
 * @returns {string[]}
 */
export function realReds(log) {
  const text = stripVTControlCharacters(log)
  const last = new Map()
  for (const [, mark, file] of text.matchAll(/^ *([✓❯×]) +\|[\w-]+\| (\S+\.test\.ts)(?= \(| RED)/gm)) last.set(file, mark)
  const failures = text.split(/^(?= *FAIL +)/m).slice(1).map((part) => ({
    file: /^ *FAIL +\|[\w-]+\| (\S+\.test\.ts)/.exec(part)?.[1],
    // Two tests with one cause stand one below the other, and the cause below the last.
    cause: /^ *(?:\w*Error|Error)\b.*$/m.exec(part)?.[0] ?? null,
  }))
  for (let at = failures.length - 2; at >= 0; at--) failures[at].cause ??= failures[at + 1].cause
  return [...last].filter(([, mark]) => mark !== "✓").map(([file]) => file).filter((file) => {
    const causes = failures.filter((each) => each.file === file).map(({ cause }) => cause)
    if (causes.length > 0) return causes.some((cause) => cause === null || !TIME_LIMIT.test(cause))
    const alone = text.split("\n").find((line) => line.includes(`| ${file} RED`))
    return alone === undefined || !TIME_LIMIT.test(alone)
  })
}

/** Notes the real reds of a check. What cannot be written is said and changes nothing: the check is red all the same. */
export function noteReds(root, { check, commit, log, now = Date.now() }, say) {
  const files = realReds(log)
  if (files.length === 0) return
  try {
    appendFileSync(fileOf(root), files.map((file) => `${JSON.stringify({ file, check, commit, at: now })}\n`).join(""))
  } catch (error) {
    say(`the red files of ${check} are not noted for the first stage of later rounds: ${error.message}`)
  }
}

/**
 * The files of the last `DAYS` days: how often each was red, on different heads, and when the last time. A line that cannot be read counts as none.
 * @returns {{ files: Map<string, { times: number, last: number }>, problem: string | null }}
 */
export function redBefore(root, now = Date.now()) {
  let text
  const file = fileOf(root)
  if (!existsSync(file)) return { files: new Map(), problem: "no gate has noted a red file yet" }
  try {
    text = readFileSync(file, "utf8")
  } catch (error) {
    return { files: new Map(), problem: error.message }
  }
  const heads = new Map()
  let broken = 0
  for (const line of text.split("\n").filter((each) => each !== "")) {
    try {
      const { file: name, commit, at } = JSON.parse(line)
      if (typeof name !== "string" || typeof commit !== "string" || !Number.isFinite(at)) throw new Error("not a line of this file")
      if (at > now || now - at > DAYS * DAY_MS) continue
      const before = heads.get(name) ?? { commits: new Set(), last: 0 }
      heads.set(name, { commits: before.commits.add(commit), last: Math.max(before.last, at) })
    } catch {
      broken += 1
    }
  }
  return { files: new Map([...heads].map(([name, { commits, last }]) => [name, { times: commits.size, last }])), problem: broken === 0 ? null : `${broken} line(s) of it cannot be read` }
}

/** The likeliest red first: the one that was red on more heads, then the one that was red last. */
export const likeliest = (a, b) => b.times - a.times || b.last - a.last || (a.file < b.file ? -1 : 1)

/**
 * Which of `files` the first stage takes: from the likeliest on, each that leaves the stage within `EXTRA_MS`. The bound is that of a run that always gives a free place to the next file
 * (R. L. Graham 1969): with m places, sum / m + (1 - 1/m) × the longest. One without a time does not fit.
 * @param {{ file: string, ms: number, times: number, last: number }[]} files
 * @param {number} places
 * @returns {Set<string>}
 */
export function fitting(files, places, extra = EXTRA_MS) {
  const taken = []
  for (const each of files.toSorted(likeliest)) {
    const all = [...taken, each].map(({ ms }) => ms)
    if (all.reduce((sum, ms) => sum + ms, 0) / places + (1 - 1 / places) * Math.max(...all) <= extra) taken.push(each)
  }
  return new Set(taken.map(({ file }) => file))
}
