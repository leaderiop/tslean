/**
 * `import "./lib/handed-over.mjs"` in a script that prints a report and then calls `process.exit` (T-P6-714): each line is handed over before the next statement runs.
 *
 * Into a pipe or a socket Node writes what fits, and keeps the rest until the reader comes. `process.exit` throws that away, so a report could end in the middle, with
 * the right exit code. Files and terminals never had this. A script that others wait for while it prints, as a runner with workers, waits at its end instead
 * (scripts/lib/end-of-output.mjs; packages/cli/src/main.ts has its own). tests/handed-over.test.ts finds a script that does neither.
 *
 * The flag is set before each write, not once: it belongs to the open pipe, which a child with the same output shares. A child of Node takes it back when it starts, and
 * restores it only when it ends by itself, not when it is killed.
 *
 * While its reader does not read, such a script answers no signal and no timer. Who ends one of them also reads its output, or is gone, and then the write ends with an error.
 */
for (const stream of [process.stdout, process.stderr]) {
  const handle = stream._handle
  if (!handle?.setBlocking) continue
  const write = stream.write
  stream.write = function (...args) {
    handle.setBlocking(true)
    return write.apply(this, args)
  }
}
