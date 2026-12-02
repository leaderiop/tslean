// DoD 45 (T-P2-16): the mutation-testing gate for @ts-lean/tsir, @ts-lean/front and @ts-lean/translate, break
// threshold 80 (Stryker, stryker.config.mjs). The whole-package scores are below 80 today (tsir 64.48 %, 2026-12-01);
// the per-package >= 80 targets are tracked by T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate).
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
// T-P2-70: the packages of IGNORE_STATIC (translate) run with Stryker's `ignoreStatic`, so their score excludes
// the only-static mutants (stryker.config.gate.mjs); after each such run this step prints how many the run left out,
// and the score is cited with that count.

import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readFileSync, rmSync } from "node:fs"
import path from "node:path"
import { BREAK, IGNORE_STATIC, MODES, PACKAGES, consistencyFailures, mutatedByPackage, reportPath, staticIgnored } from "../../stryker.config.gate.mjs"

export const title = "mutation gate (stryker, DoD 45)"

/** One Stryker run of a package in `root` (all its sources when `files` is undefined); returns the exit status. */
function stryker(pkg, files, root) {
  const env = { ...process.env, TSL_STRYKER_PACKAGE: pkg, TSL_STRYKER_BREAK: String(BREAK) }
  if (files === undefined) delete env.TSL_STRYKER_MUTATE
  else env.TSL_STRYKER_MUTATE = files.join(",")
  const result = spawnSync("npx", ["stryker", "run", "stryker.config.mjs"], { cwd: root, stdio: "inherit", env })
  if (result.error !== undefined) throw result.error
  return result.status ?? 1
}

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
  const mode = process.env.TSL_MUTATION ?? ""
  if (!MODES.includes(mode)) {
    console.error(`mutation gate: TSL_MUTATION must be unset, "pr" or "nightly"; got "${mode}"`)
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
  let status = 0
  for (const [pkg, files] of groups) {
    const report = path.join(root, reportPath(pkg))
    // A run that stops before its report must not leave the previous run's report to be read as its own.
    rmSync(report, { force: true })
    const code = runStryker(pkg, files, root)
    console.log(`mutation gate: ${pkg} ${files === undefined ? "(all sources)" : `(${files.length} changed source(s))`} exit ${code}`)
    if (code !== 0) status = 1
    if (!IGNORE_STATIC.includes(pkg)) continue
    let ignored
    try {
      ignored = staticIgnored(JSON.parse(readFileSync(report, "utf8")))
    } catch (error) {
      console.error(`mutation gate: ${pkg} runs with ignoreStatic, but its report ${reportPath(pkg)} is unreadable (${error.message}), so the only-static mutants it left out are uncounted`)
      status = 1
      continue
    }
    console.log(`mutation gate: ${pkg} score excludes ${ignored} only-static mutant(s) (ignoreStatic, reported as Ignored)`)
  }
  return status
}
