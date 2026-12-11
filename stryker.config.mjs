// Mutation-testing gate (T-P2-16, DoD planned gate 45: `stryker run` per package, mutation score >= 80).
//
// One config, one package per run: TSL_STRYKER_PACKAGE selects tsir | front | translate (the three src packages the
// gate was triggered by). The runner is vitest with stryker.config.vitest.mjs, narrowed to the package, so
// a mutant is judged by the in-process tests of packages/<pkg>/test (stryker.config.vitest.mjs says why spawning ones are left out).
//
//   TSL_STRYKER_PACKAGE=tsir npx stryker run stryker.config.mjs
//
// TSL_STRYKER_MUTATE (optional, comma-separated globs or files) narrows `mutate` to a subset, which is how the
// PR-scoped incremental run (scripts/check-steps/65-mutation.mjs) mutates only the files a branch changed.
// Translate runs with Stryker's `ignoreStatic` (IGNORE_STATIC in stryker.config.gate.mjs, T-P2-70); tsir and front do not.
// Reports and the sandbox go under .reports/tmp/ (gitignored); nothing here writes a tracked file.
//
// TSL_STRYKER_INCREMENTAL=1 turns Stryker's incremental mode on, always through the exactness wrapper
// (scripts/mutation-incremental.mjs, T-P2-97, D-15 decision 7): before the run it keeps, prunes or deletes the seed
// (.reports/tmp/stryker/<pkg>/incremental.json) by the one reuse rule, and records HEAD in the sidecar beside it.
// Without a valid decision the run is cold. Unset, the run is not incremental and the wrapper does nothing.

import path from "node:path"
import { fileURLToPath } from "node:url"
import { incrementalOption, incrementalPath } from "./scripts/mutation-incremental.mjs"
import { BREAK, IGNORE_STATIC, PACKAGES, reportPath } from "./stryker.config.gate.mjs"

const pkg = process.env.TSL_STRYKER_PACKAGE ?? ""
if (!PACKAGES.includes(pkg)) {
  throw new Error(`TSL_STRYKER_PACKAGE must be one of ${PACKAGES.join(", ")}; got "${pkg}"`)
}

const narrowed = (process.env.TSL_STRYKER_MUTATE ?? "")
  .split(",")
  .map((entry) => entry.trim())
  .filter((entry) => entry !== "")

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  packageManager: "pnpm",
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: { configFile: "stryker.config.vitest.mjs" },
  mutate: narrowed.length > 0 ? narrowed : [`packages/${pkg}/src/**/*.ts`, `!packages/${pkg}/src/**/*.d.ts`],
  coverageAnalysis: "perTest",
  // T-P2-70: translate leaves only-static mutants out of the run and the score (stryker.config.gate.mjs says why); its
  // score cites the Ignored count step 65 prints. Requires perTest coverage (above).
  ignoreStatic: IGNORE_STATIC.includes(pkg),
  // Vitest strips types without checking them, so Stryker's `// @ts-nocheck` insertion is not needed; left on, it
  // rewrites the TypeScript fixtures the front-end tests parse (packages/*/test/fixtures/**) and fails the dry run.
  disableTypeChecks: false,
  // The sandbox is a copy of the repository: leave out the Lean build and scratch outputs (gigabytes, never read by
  // an in-process package test).
  ignorePatterns: [".lake", ".tmp", ".reports/tmp", ".reports/bdd/out", "lean/**/.lake", "el-check-*"],
  incremental: incrementalOption({ root: path.dirname(fileURLToPath(import.meta.url)), pkg, narrowed }),
  incrementalFile: incrementalPath(pkg),
  tempDirName: `.reports/tmp/stryker/${pkg}/sandbox`,
  cleanTempDir: true,
  // The instrumented front-end suite with per-test coverage takes over the 5 min default on a loaded machine.
  dryRunTimeoutMinutes: 30,
  concurrency: Number(process.env.TSL_STRYKER_CONCURRENCY ?? 4),
  timeoutMS: 30_000,
  thresholds: { high: 90, low: BREAK, break: Number(process.env.TSL_STRYKER_BREAK ?? BREAK) },
  reporters: ["clear-text", "progress", "json"],
  jsonReporter: { fileName: reportPath(pkg) },
}
