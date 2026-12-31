/**
 * The generators that take a place in the queue of heavy runs (`MAKERS` of ./gate-rules.mjs). In a file of its own: scripts/heavy.mjs asks for them too, and
 * test files whose records name what heavy.mjs imports must not run again for each change of the table of the gate (T-P6-622, T-P6-662).
 */
export const QUEUED_GENERATORS = {
  recordedTsir: ["node", "scripts/record-tsir.mjs", "--all"],
  census: ["node", "scripts/tsl-census.mjs", "--corpus", "generality"],
  qadi: ["node", "--experimental-strip-types", "scripts/tsl-census.mjs"],
  qadiEndToEnd: ["node", "--experimental-strip-types", "scripts/tsl-census.mjs", "--translate"],
  leanScenarios: ["node", "scripts/lean-scenarios.mjs", "--write"],
  unsupportedFeatures: ["node", "--experimental-strip-types", "scripts/gen-unsupported-features.mjs"],
  // Not through pnpm: it reads the load of the machine, and asks its registry once a day whether there is a newer pnpm. No answer of such a run can be kept (T-P6-744).
  digest: ["node", "--experimental-strip-types", "packages/cli/src/main.ts", "verify", "--gate", "--report", ".reports/tsl/verify/report.json", "--digest", "packages/cli/test/golden/corpus.report.digest.json"],
}

/** All that a change asks for, one after the other in one place (T-P6-670). A base may follow. */
export const ALL_GENERATORS = ["node", "scripts/run-generators.mjs"]

/**
 * The check-steps that make committed files again and compare, for minutes, each with the command that writes the same by hand. No landing runs that command
 * before its gate: the step begins with the gate, beside the other checks, and when a file is old it leaves the new one (scripts/take-made.mjs, T-P6-684).
 */
export const MADE_BY_STEP = new Map([
  ["71-census-freshness", QUEUED_GENERATORS.qadi],
  ["81-lean-scenarios", QUEUED_GENERATORS.leanScenarios],
  ["88-census-generality-fresh", QUEUED_GENERATORS.census],
  ["88-qadi-e2e-fresh", QUEUED_GENERATORS.qadiEndToEnd],
])

/** Is `command` a generator that a landing place runs before its gate? */
export const isGenerator = (command) =>
  Object.values(QUEUED_GENERATORS).some((maker) => maker.join("\0") === command.join("\0")) ||
  (command.length <= ALL_GENERATORS.length + 1 && ALL_GENERATORS.every((word, index) => command[index] === word))
