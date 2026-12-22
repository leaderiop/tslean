// DoD 45 (T-P2-16): the mutation-testing gate for @ts-lean/tsir, @ts-lean/front and @ts-lean/translate, break
// threshold 80 on the strict full-denominator score (T-P2-95, below). The whole-package scores are below 80 today
// (tsir 64.48 %, 2026-12-01); the per-package >= 80 targets are tracked by T-P2-63 (tsir), T-P2-64 (front) and
// T-P2-65 (translate).
//
// A full run is hours (measured in T-P2-16: 7,737 / 25,211 / 13,609 mutants), far over the 5 min budget of
// `pnpm check`, so the Stryker run is a mode of this step that `pnpm check` and CI do not select (both leave
// TSL_MUTATION unset). Nothing gates the score yet: the nightly schedule is T-P4-08 (human gate H-10), and per-PR
// enforcement is T-P2-66, after T-P2-63/64/65.
//
//   (unset)              the consistency check only (stryker.config.gate.mjs): seconds, always part of `pnpm check`;
//   TSL_MUTATION=pr      Stryker on the measured package sources the branch changed since TSL_MUTATION_BASE
//                        (default `main`), one run per package, each failing below the threshold;
//   TSL_MUTATION=nightly Stryker on every measured package, each failing below the threshold.
//
// Reports: .reports/tmp/stryker/<package>/mutation.json (gitignored).
//
// T-P4-22 (owner decision 2026-12-13, "do not run mutation tests on ci"): under the `ci` check profile
// (scripts/lib/check-profile.mjs: TSL_CHECK_PROFILE=ci, or GITHUB_ACTIONS=true) the pr and nightly modes refuse to start
// (exit 2, before any Stryker run); the unset mode's consistency check runs there as everywhere. While mutation testing
// is deferred (D-21 item 6, T-TRK-46) they refuse locally too, unless TSL_CHECK_PROFILE=local.
//
// T-P2-95 (D-15 decisions 8-10): after every run this step reads the report and prints Stryker's standard score next
// to the strict full-denominator score (fullDenominatorScore, stryker.config.gate.mjs) and the Timeout split (Hit limit
// reached vs time-based). The strict score decides the break: Stryker runs with its own break threshold at 0
// (strykerEnv), so its exit status reports only a failed run, and the step fails a package whose strict score is
// below BREAK, or whose report is unreadable. The denominator is the report's mutants, or the package's T-P2-94
// enumeration when TSL_MUTATION_PLAN names one (comma-separated saved `mutation-enumerate.mjs --json` outputs, each
// applied to the run of its `package`). No time-based Timeout is confirmed until T-P2-98 supplies them.
//
// T-P2-109 (D-15 decision 10): the committed equivalence register `.plan/mutation-equivalents.json`
// (scripts/mutation-equivalents.mjs) is validated in every mode, the unset one included: schema, duplicate keys,
// canonical text, and each entry's pin at its own commit. A scored run passes fullDenominatorScore only the entries that
// apply at HEAD (the enclosing function's source at HEAD hashes to the pinned value); each void entry of the package is
// printed and counts as undetected. A whole-package run whose registered equivalents exceed 2 % of its mutants fails
// with the PROTOCOL §10 stop. No other source of equivalents (a handoff, a comment) is read.
//
// T-P2-97 (D-15 decision 7): a run with TSL_STRYKER_INCREMENTAL=1 in the environment (strykerEnv passes it through) is
// incremental only through the exactness wrapper: stryker.config.mjs calls scripts/mutation-incremental.mjs before
// Stryker reads the seed, which keeps it, prunes the test files changed outside a test body from it, or deletes it
// (cold), by the sidecar's commit and input hash, and prints its decision. Unset, every run here is cold.
//
// T-P2-70, T-P2-100: every run here is the iterate profile's (PROFILES in stryker.config.gate.mjs, D-15 decision 8):
// an early warning, never an attestation. strykerEnv pins TSL_STRYKER_PROFILE=iterate and TSL_STRYKER_PHASE=A. The
// packages whose iterate run sets Stryker's `ignoreStatic` (translate) print, after each run, how many only-static
// mutants the run left out (reported as Ignored, undetected in the strict score); the audit profile's Phase B, run by
// scripts/mutation-ledger.mjs, measures them.

import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readFileSync, rmSync } from "node:fs"
import path from "node:path"
import {
  BREAK,
  MODES,
  PACKAGES,
  consistencyFailures,
  formatScore,
  fullDenominatorScore,
  ignoreStaticOf,
  mutatedByPackage,
  reportPath,
  staticIgnored,
} from "../../stryker.config.gate.mjs"
import { FORMAT } from "../mutation-enumerate.mjs"
import { applicableEntries, gitSource, packageOf, readRegister, registerFailures, shareFailure } from "../mutation-equivalents.mjs"
import { checkProfile, skipsMutation } from "../lib/check-profile.mjs"

export const title = "mutation gate (stryker, DoD 45)"

/**
 * The environment of one Stryker run of a package (all its sources when `files` is undefined). Stryker's own break
 * threshold is 0, so it never fails on its standard score: the step breaks on the strict score (T-P2-95). The run is
 * the iterate profile's (Phase A), whatever the caller's environment says (T-P2-100).
 */
export function strykerEnv(pkg, files, base = process.env) {
  const env = { ...base, TSL_STRYKER_PACKAGE: pkg, TSL_STRYKER_BREAK: "0", TSL_STRYKER_PROFILE: "iterate", TSL_STRYKER_PHASE: "A" }
  if (files === undefined) delete env.TSL_STRYKER_MUTATE
  else env.TSL_STRYKER_MUTATE = files.join(",")
  return env
}

/** One Stryker run of a package in `root` (all its sources when `files` is undefined); returns the exit status. */
function stryker(pkg, files, root) {
  const result = spawnSync("npx", ["stryker", "run", "stryker.config.mjs"], { cwd: root, stdio: "inherit", env: strykerEnv(pkg, files) })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}

/** The commit HEAD names in `root`. */
const headOf = (root) => execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim()

/**
 * The step. `root` and `runStryker` are the repository and the Stryker run (`(pkg, files, root) => status`); the
 * check-step runner passes neither, and tests/mutation-gate.test.ts passes a fixture root and a fake run.
 */
export function run({ root = process.cwd(), runStryker = stryker } = {}) {
  const failures = consistencyFailures(root)
  if (failures.length > 0) {
    for (const failure of failures) console.error(`mutation gate: ${failure}`)
    return 1
  }
  const readSource = gitSource(root)
  const registerProblems = registerFailures(root, readSource)
  if (registerProblems.length > 0) {
    for (const failure of registerProblems) console.error(`mutation gate: equivalence register: ${failure}`)
    return 1
  }
  const mode = process.env.TSL_MUTATION ?? ""
  if (!MODES.includes(mode)) {
    console.error(`mutation gate: TSL_MUTATION must be unset, "pr" or "nightly"; got "${mode}"`)
    return 2
  }
  if (mode !== "") {
    // T-P4-22, owner decision 2026-12-13: no mutation testing on CI; the T-P2-101 runner attests on the owner's machine.
    let profile
    try {
      profile = checkProfile()
    } catch (error) {
      console.error(`mutation gate: ${error.message}`)
      return 2
    }
    if (profile === "ci") {
      console.error(
        `mutation gate: TSL_MUTATION=${mode} refuses to start on CI (owner decision 2026-12-13: do not run mutation tests on ci); ` +
          "mutation testing runs on the owner's machine (the T-P2-101 runner attests into mutation-ledger, and a local pnpm check keeps this step)",
      )
      return 2
    }
    if (skipsMutation(profile)) {
      console.error(`mutation gate: TSL_MUTATION=${mode} refuses to start while mutation testing is deferred (D-21; TSL_CHECK_PROFILE=local runs it)`)
      return 2
    }
  }
  let plans
  try {
    plans = enumerations(root, process.env.TSL_MUTATION_PLAN ?? "")
  } catch (error) {
    console.error(`mutation gate: ${error.message}`)
    return 2
  }
  if (mode === "") {
    console.log(`mutation gate: consistent for ${PACKAGES.join(", ")}; the score is not run here (TSL_MUTATION=pr or nightly runs Stryker)`)
    return 0
  }
  let groups
  if (mode === "nightly") {
    groups = new Map(PACKAGES.map((pkg) => [pkg, undefined]))
  } else {
    const base = process.env.TSL_MUTATION_BASE ?? "main"
    const changed = execFileSync("git", ["diff", "--name-only", "--diff-filter=d", `${base}...HEAD`], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((line) => line !== "")
    groups = mutatedByPackage(changed, (file) => existsSync(path.join(root, file)))
    if (groups.size === 0) {
      console.log(`mutation gate: no source of ${PACKAGES.join(", ")} changed since ${base}; nothing to mutate`)
      return 0
    }
  }
  // Only the entries that apply at the scored commit (HEAD) adjust a score; git is asked only when there are entries.
  const { register } = readRegister(root)
  const equivalents = register.entries.length === 0 ? { applicable: [], void: [] } : applicableEntries(register, headOf(root), readSource)
  let status = 0
  for (const [pkg, files] of groups) {
    const report = path.join(root, reportPath(pkg))
    // A run that stops before its report must not leave the previous run's report to be read as its own.
    rmSync(report, { force: true })
    const code = runStryker(pkg, files, root)
    console.log(`mutation gate: ${pkg} ${files === undefined ? "(all sources)" : `(${files.length} changed source(s))`} exit ${code}`)
    if (code !== 0) status = 1
    let parsed
    try {
      parsed = JSON.parse(readFileSync(report, "utf8"))
    } catch (error) {
      console.error(`mutation gate: ${pkg} report ${reportPath(pkg)} is unreadable (${error.message}), so the run is unscored`)
      status = 1
      continue
    }
    let score
    try {
      score = fullDenominatorScore(parsed, { enumerated: plans.get(pkg), register: equivalents.applicable })
    } catch (error) {
      console.error(`mutation gate: ${pkg} report ${reportPath(pkg)} cannot be scored (${error.message})`)
      status = 1
      continue
    }
    for (const line of scoreLines(pkg, score, plans.has(pkg))) console.log(line)
    for (const entry of equivalents.void) {
      if (packageOf(entry.key) === pkg) console.log(`mutation gate: ${pkg}: register entry ${entry.key} is void (${entry.reason}); counted undetected`)
    }
    // The 2 % limit is per package, so only a whole-package run measures it; a PR run scores a part of the package.
    const share = files === undefined ? shareFailure(pkg, score.counts.equivalent, score.counts.total + score.counts.equivalent) : null
    if (share !== null) {
      console.error(`mutation gate: ${share}`)
      status = 1
    }
    if (ignoreStaticOf(pkg, { profile: "iterate", phase: "A" })) {
      console.log(`mutation gate: ${pkg} left out ${staticIgnored(parsed)} only-static mutant(s) (ignoreStatic, reported as Ignored; undetected in the strict score)`)
    }
    if (score.strict !== null && score.strict < BREAK) {
      console.error(`mutation gate: ${pkg} strict full-denominator score ${formatScore(score.strict)} % is below the break threshold ${BREAK}`)
      status = 1
    }
  }
  return status
}

/** The lines step 65 prints for a scored run: both scores, then the Timeout split (T-P2-95). */
export function scoreLines(pkg, score, enumerated) {
  const { counts, timeouts, stryker } = score
  const adjustments = [
    enumerated ? "denominator: the T-P2-94 enumeration" : "denominator: every mutant of the report",
    ...(counts.missing > 0 ? [`${counts.missing} missing (undetected)`] : []),
    ...(counts.extra > 0 ? [`${counts.extra} outside the enumeration (not scored)`] : []),
    ...(counts.equivalent > 0 ? [`${counts.equivalent} registered equivalent (left out)`] : []),
  ]
  return [
    `mutation gate: ${pkg} score: standard ${formatScore(score.standard)} % (${stryker.detected}/${stryker.valid}), strict full-denominator ${formatScore(score.strict)} % (${counts.detected}/${counts.total}); ${adjustments.join(", ")}`,
    `mutation gate: ${pkg} timeouts: ${timeouts.hitLimit} hit limit (detected), ${timeouts.timeBased} time-based (${timeouts.confirmed} confirmed, detected; the rest undetected)`,
  ]
}

/**
 * The T-P2-94 enumerations TSL_MUTATION_PLAN names, by package: a comma-separated list of saved
 * `scripts/mutation-enumerate.mjs --json` outputs, relative to `root`. Empty when unset; an unreadable file, a file
 * that is not an enumeration of a measured package, or two files for one package is an error.
 */
export function enumerations(root, spec) {
  const plans = new Map()
  for (const file of spec.split(",").map((entry) => entry.trim()).filter((entry) => entry !== "")) {
    let plan
    try {
      plan = JSON.parse(readFileSync(path.resolve(root, file), "utf8"))
    } catch (error) {
      throw new Error(`TSL_MUTATION_PLAN: ${file} is unreadable (${error.message})`)
    }
    if (plan?.format !== FORMAT || !PACKAGES.includes(plan.package)) {
      throw new Error(`TSL_MUTATION_PLAN: ${file} is not a ${FORMAT} enumeration of ${PACKAGES.join(", ")}`)
    }
    if (plans.has(plan.package)) throw new Error(`TSL_MUTATION_PLAN names two enumerations of ${plan.package}`)
    plans.set(plan.package, plan)
  }
  return plans
}
