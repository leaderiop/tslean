/**
 * The generators that take a place in the queue of heavy runs (`MAKERS` of ./gate-rules.mjs). In a file of its own: scripts/heavy.mjs asks for them too, and
 * test files whose records name what heavy.mjs imports must not run again for each change of the table of the gate (T-P6-622, T-P6-662).
 */
export const QUEUED_GENERATORS = {
  recordedTsir: ["node", "scripts/record-tsir.mjs", "--all"],
  census: ["node", "scripts/tsl-census.mjs", "--corpus", "generality"],
  qadi: ["node", "--experimental-strip-types", "scripts/tsl-census.mjs"],
  qadiEndToEnd: ["node", "--experimental-strip-types", "scripts/tsl-census.mjs", "--translate"],
  leanScenarios: ["node", "scripts/lean-scenarios.mjs", "--write", "--build"],
  unsupportedFeatures: ["node", "--experimental-strip-types", "scripts/gen-unsupported-features.mjs"],
  digest: ["pnpm", "ts-lean", "verify", "--gate", "--report", ".reports/tsl/verify/report.json", "--digest", "packages/cli/test/golden/corpus.report.digest.json"],
}

/** All that a change asks for, one after the other in one place (T-P6-670). A base may follow. */
export const ALL_GENERATORS = ["node", "scripts/run-generators.mjs"]

/** The check-steps that only run a generator again and compare: its run counts for them, and the gate does not run it twice (T-P6-684). */
const KEPT_FOR = new Map([
  ["71-census-freshness", QUEUED_GENERATORS.qadi],
  ["81-lean-scenarios", QUEUED_GENERATORS.leanScenarios],
  ["88-census-generality-fresh", QUEUED_GENERATORS.census],
  ["88-qadi-e2e-fresh", QUEUED_GENERATORS.qadiEndToEnd],
])
export const isKept = (step) => KEPT_FOR.has(step)
const KEEPS = ["node", "scripts/keep-made.mjs"]
/** The command of the generator that `step` compares with, so that its run is recorded for the step (scripts/keep-made.mjs). */
export const keptFor = (step) => [...KEEPS, step, "--", ...KEPT_FOR.get(step)]
/** `{ step, command }` of such a command; of another one the step is null. */
export const unkept = (command) => (KEEPS.every((word, index) => command[index] === word) ? { step: command[2], command: command.slice(4) } : { step: null, command })

/** Is `command` a generator that a landing place runs before its gate? */
export const isGenerator = (command) =>
  Object.values(QUEUED_GENERATORS).some((maker) => maker.join("\0") === unkept(command).command.join("\0")) ||
  (command.length <= ALL_GENERATORS.length + 1 && ALL_GENERATORS.every((word, index) => command[index] === word))
