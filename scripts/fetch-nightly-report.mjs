#!/usr/bin/env node
/**
 * Brings the report of the nightly differential run back into the repository (T-P6-501):
 *
 *   node scripts/fetch-nightly-report.mjs               fetch, check and commit it to `main`, under the main lock
 *   node scripts/fetch-nightly-report.mjs --check-age   say how old the committed one is; red past MAX_AGE_DAYS
 *
 * It takes the newest completed run of `.github/workflows/nightly.yml` on `main` whose job `drt` is green. The other jobs have no say: they measure
 * other things. The run, its commit and the report are checked, and a report that fails is refused; no older one is taken in its place.
 * It commits one file, REPORT, and nothing when it has that report already. It does not push.
 *
 * The age is a matter of a phase exit or a release (`.plan/KPI-GATES.md`): no daily check calls `--check-age`, since it would turn red by time alone.
 *
 * Exit code: 0 when the report was taken or is the one that is here, or is young enough; 3 when the job `drt` of the newest night is red (an older
 * green report was taken all the same, if there is one): these two are the answer for the day. 1 when the report was refused, could not be fetched
 * or committed, or is too old: a later try may give another answer. 2 on a wrong argument.
 */
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { primaryCheckout, withMainLock } from "./lib/main-lock.mjs"

export const REPORT = ".reports/tsl/drt/nightly.json"
export const WORKFLOW = ".github/workflows/nightly.yml"
/** `NIGHTLY_MIN_TOTAL` of packages/cli/src/pipeline/drt-corpus.ts (TSL-S3); a test compares them. */
export const MIN_CASES = 1_000_000
/** How old the report may be at a phase exit or a release. No document gave a number: 7 is the choice of T-P6-501, agreed with the coordinator on 2026-12-28. */
export const MAX_AGE_DAYS = 7
const DAY_MS = 86_400_000

export class Refused extends Error {}

const say = (line) => console.log(`fetch-nightly-report: ${line}`)

function output(cwd, program, ...args) {
  const { status, signal, error, stdout, stderr } = spawnSync(program, args, { cwd, encoding: "utf8", timeout: 180_000, maxBuffer: 64 << 20 })
  if (status !== 0) throw new Refused(`\`${program} ${args.join(" ")}\` failed (${error?.code ?? signal ?? `exit ${status}`}): ${(stderr ?? "").trim().slice(-400)}`)
  return stdout
}

/** The night of a report, `YYYY-MM-DD`: the workflow gives the UTC date as the seed. `null` for a seed that is no date. */
export function nightOf(report) {
  const [, year, month, day] = /^(\d{4})(\d{2})(\d{2})$/.exec(String(report.seed)) ?? []
  const night = `${year}-${month}-${day}`
  const at = Date.parse(`${night}T00:00:00Z`)
  return Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== night ? null : night
}

/** Why `run` is not a night of `repository`, or `null`. */
export function whyNotThisRun(run, repository) {
  if (run.repository?.full_name !== repository || run.head_repository?.full_name !== repository) return `it belongs to ${run.head_repository?.full_name ?? "no repository"}, not to ${repository}`
  if (run.path !== WORKFLOW) return `it is a run of ${run.path}, not of ${WORKFLOW}`
  if (run.head_branch !== "main") return `it ran on ${run.head_branch}, not on main`
  return null
}

/** Why `report` is not the result of the night of `run`, or `null`. */
export function whyNotThisReport(report, run) {
  if (!String(report.format).startsWith("tsl-drt-report/") || report.profile !== "nightly") return `it is a ${report.format} of the profile ${report.profile}, not a nightly report`
  if (report.verdict !== "pass") return `its verdict is ${report.verdict}, although the job is green`
  const { cases, divergences, harness } = report.totals ?? {}
  if (divergences !== 0 || harness !== 0) return `it has ${divergences} divergences and ${harness} errors of the harness, although its verdict is pass`
  if (!(cases >= MIN_CASES)) return `it has ${cases} cases, and a night has at least ${MIN_CASES}`
  const night = nightOf(report)
  if (night === null || night < run.created_at.slice(0, 10) || night > run.updated_at.slice(0, 10)) return `its seed ${report.seed} is not the date of the run, ${run.created_at.slice(0, 10)}`
  return null
}

function repositoryOf(root) {
  const url = output(root, "git", "remote", "get-url", "origin").trim()
  const name = /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/.exec(url)?.[1]
  if (name === undefined) throw new Refused(`origin is ${url}, which is no repository of GitHub`)
  return name
}

/** The newest run whose job `drt` is green, or `null`, and whether a newer one is red; it names those that it passes over. */
function newestGreen(root, repository) {
  const { workflow_runs: runs } = JSON.parse(output(root, "gh", "api", `repos/${repository}/actions/workflows/${path.basename(WORKFLOW)}/runs?branch=main&status=completed&per_page=14`))
  let red = false
  for (const run of [...runs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const { jobs } = JSON.parse(output(root, "gh", "api", `repos/${repository}/actions/runs/${run.id}/jobs?per_page=100`))
    const result = jobs.find((job) => job.name === "drt")?.conclusion ?? "missing"
    if (result === "success") return { run, red }
    red = true
    say(`WARNING: the job drt of the night ${run.created_at.slice(0, 10)} is not green (${result}): run ${run.id}`)
  }
  return { run: null, red }
}

function isOnMain(root, commit) {
  return spawnSync("git", ["merge-base", "--is-ancestor", commit, "main"], { cwd: root, timeout: 60_000 }).status === 0
}

/** Fetches, checks and commits; answers whether the newest night is red. */
export async function fetchReport(from) {
  const root = primaryCheckout(from)
  const repository = repositoryOf(root)
  const { run, red } = newestGreen(root, repository)
  if (run === null && !red) throw new Refused("GitHub names no completed run of the workflow")
  if (run === null) {
    say("no night with a green job drt among the last 14 completed runs")
    return red
  }
  const refuse = (why) => {
    if (why !== null) throw new Refused(`the report of run ${run.id} is refused: ${why}`)
  }
  refuse(whyNotThisRun(run, repository))
  if (!isOnMain(root, run.head_sha)) refuse(`its commit ${run.head_sha} is not on main here`)

  const scratch = mkdtempSync(path.join(tmpdir(), "tsl-nightly-report-"))
  let text
  try {
    output(root, "gh", "run", "download", String(run.id), "-R", repository, "-n", "drt-nightly", "-D", scratch)
    text = readFileSync(path.join(scratch, "nightly.json"), "utf8")
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
  const report = JSON.parse(text)
  refuse(whyNotThisReport(report, run))
  const night = nightOf(report)
  const what = `the night ${night}: ${report.totals.cases} cases, 0 divergences, at ${run.head_sha.slice(0, 9)} (run ${run.id})`

  await withMainLock({ primary: root, who: "fetch-nightly-report", what: "nightly report", say }, () => {
    const branch = output(root, "git", "branch", "--show-current").trim()
    if (branch !== "main") throw new Refused(`the primary checkout is on ${branch || "no branch"}, not on main`)
    const changed = output(root, "git", "status", "--porcelain", "--untracked-files=no").trim()
    if (changed !== "") throw new Refused(`the primary checkout has changes: ${changed.split("\n").join(", ")}`)
    const file = path.join(root, REPORT)
    const before = readFileSync(file, "utf8")
    if (before === text) return say(`nothing new since ${what}`)
    const had = nightOf(JSON.parse(before))
    if (had !== null && had > night) throw new Refused(`the committed report is of ${had}, newer than ${what}`)
    try {
      writeFileSync(file, text)
      output(root, "git", "commit", "--quiet", "--only", "-m", `nightly: ${what}`, "--", REPORT)
    } catch (error) {
      output(root, "git", "checkout", "--quiet", "HEAD", "--", REPORT)
      throw error
    }
    say(`committed ${what}`)
  })
  return red
}

/** How old the committed report is: `{ line, failed }`. */
export function ageOf(report, now) {
  const night = nightOf(report)
  if (night === null) return { line: `the seed ${report.seed} of ${REPORT} is not the date of a night: its age is unknown`, failed: true }
  const days = Math.floor((now - Date.parse(`${night}T00:00:00Z`)) / DAY_MS)
  return { line: `${REPORT} is of the night ${night}, ${days} days old (at a phase exit or a release at most ${MAX_AGE_DAYS})`, failed: days > MAX_AGE_DAYS }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  try {
    if (args.length === 0) {
      if (await fetchReport(process.cwd())) process.exitCode = 3
    } else if (args.length === 1 && args[0] === "--check-age") {
      const { line, failed } = ageOf(JSON.parse(readFileSync(REPORT, "utf8")), Date.now())
      say(line)
      if (failed) process.exitCode = 1
    } else {
      console.error("usage: node scripts/fetch-nightly-report.mjs [--check-age]")
      process.exitCode = 2
    }
  } catch (error) {
    console.error(`fetch-nightly-report: ${error.message}`)
    process.exitCode = 1
  }
}
