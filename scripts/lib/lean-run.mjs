/**
 * Printing a `LeanRun` (T-PIPE-11, D-12 L1).
 *
 * The scripts and check steps reach Lean through the `LeanToolchain` port (`packages/cli/src/lean/index.ts`), which
 * captures lake's output and returns it parsed: `diagnostics` (located errors, warnings and infos) and `lines` (every
 * other non-empty line: lake progress, unlocated `error:` lines, `#eval` output). A step that used to stream lake's
 * output to the console prints this text when the run fails, so its failure output keeps lake's information.
 */

/** One diagnostic spelled the way `lake build` prints it: `<severity>: <file>:<line>:<column>: <message>` (a
 * multi-line message kept whole), and the name that `lean` itself gives an error behind the severity. */
export const formatLeanDiagnostic = (d) => `${d.severity}${d.name === undefined ? "" : `(${d.name})`}: ${d.file}:${d.line}:${d.column}: ${d.message}`

/** The text of a run: every diagnostic, in output order, then every other line, in order; `\n`-joined. */
export const leanRunText = (run) => [...run.diagnostics.map(formatLeanDiagnostic), ...run.lines].join("\n")

/** Prints the run's text to stderr when it failed (`exit !== 0`), followed by the line `heading` when one is given (as
 * the streamed output used to be followed by the step's own failure line); prints nothing for a run that passed.
 * Returns the run's exit code. */
export function reportLeanRun(run, heading) {
  if (run.exit === 0) return 0
  const text = leanRunText(run)
  if (text !== "") console.error(text)
  if (heading !== undefined) console.error(heading)
  return run.exit
}
