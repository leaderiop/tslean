/**
 * `import "./lib/handed-over.mjs"` in a script that prints a report and then calls `process.exit` (T-P6-714): each line is handed over before the next statement runs.
 *
 * Into a pipe or a socket Node writes what fits, and keeps the rest until the reader comes. `process.exit` throws that away, so a report could end in the middle, with
 * the right exit code. Files and terminals never had this. A script that others wait for while it prints, as a runner with workers, waits at its end instead
 * (scripts/lib/test-record-run.mjs, packages/cli/src/main.ts).
 */
for (const stream of [process.stdout, process.stderr]) stream._handle?.setBlocking?.(true)
