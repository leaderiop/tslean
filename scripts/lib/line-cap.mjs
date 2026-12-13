/**
 * A line-length cap for what scripts/run-check.mjs echoes of vitest's output (T-P4-22).
 *
 * packages/drt/test/tsrunner.test.ts ("2 MB written to stdout") lets a worker write a 2,000,000-character line, and it
 * reaches vitest's output twice. On GitHub Actions each such line stalled the runner's log pipeline for 45 to 90 minutes
 * ("context canceled" in the live log, 2 h 40 min of the job's wall time after vitest itself had finished): every one of
 * the 16 `check` runs that reached the vitest phase carried both lines (the T-P4-22 census, .reports/tsl/ci/README.md).
 *
 * The cap changes only the echo: run-check judges vitest from its JSON report and keeps the uncapped text for the
 * unhandled-error scan, so nothing a gate reads is shortened. A line longer than `max` characters is echoed up to `max`
 * and ends with one marker naming how many characters were not shown.
 */
import { StringDecoder } from "node:string_decoder"

/** The longest line run-check echoes whole, in characters. */
export const ECHO_LINE_MAX = 10_000

/** The marker that ends a capped line. */
export const capMarker = (dropped) => ` … [run-check: ${dropped} more characters of this line not shown]`

/**
 * A writer that forwards chunks (Buffers or strings, split anywhere, a multi-byte character included) to `write`,
 * every line cut to `max` characters plus the marker. `end()` flushes a pending marker of a last line with no newline.
 */
export function lineCapper(write, max = ECHO_LINE_MAX) {
  const decoder = new StringDecoder("utf8")
  let length = 0
  let dropped = 0
  const take = (text) => {
    let out = ""
    let start = 0
    for (;;) {
      const newline = text.indexOf("\n", start)
      const piece = text.slice(start, newline === -1 ? text.length : newline)
      const room = Math.max(0, max - length)
      const kept = piece.slice(0, room)
      out += kept
      length += kept.length
      dropped += piece.length - kept.length
      if (newline === -1) break
      if (dropped > 0) out += capMarker(dropped)
      out += "\n"
      length = 0
      dropped = 0
      start = newline + 1
    }
    if (out !== "") write(out)
  }
  return {
    write: (chunk) => take(typeof chunk === "string" ? chunk : decoder.write(chunk)),
    end: () => {
      const rest = decoder.end()
      if (rest !== "") take(rest)
      if (dropped > 0) {
        write(capMarker(dropped))
        dropped = 0
      }
    },
  }
}
