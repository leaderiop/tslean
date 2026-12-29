/**
 * The generators that take a place in the queue of heavy runs (`MAKERS` of ./gate-rules.mjs). In a file of its own: scripts/heavy.mjs asks for them too, and
 * test files whose records name what heavy.mjs imports must not run again for each change of the table of the gate (T-P6-622, T-P6-662).
 */
export const QUEUED_GENERATORS = {
  recordedTsir: ["node", "scripts/record-tsir.mjs", "--all"],
  census: ["node", "scripts/tsl-census.mjs", "--corpus", "generality"],
  digest: ["pnpm", "ts-lean", "verify", "--gate", "--report", ".reports/tsl/verify/report.json", "--digest", "packages/cli/test/golden/corpus.report.digest.json"],
}

/** All that a change asks for, one after the other in one place (T-P6-670). A base may follow. */
export const ALL_GENERATORS = ["node", "scripts/run-generators.mjs"]

/** Is `command` a generator that a landing place runs before its gate? */
export const isGenerator = (command) =>
  Object.values(QUEUED_GENERATORS).some((maker) => maker.join("\0") === command.join("\0")) ||
  (command.length <= ALL_GENERATORS.length + 1 && ALL_GENERATORS.every((word, index) => command[index] === word))
