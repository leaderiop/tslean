/** The global setup of vitest (T-P6-452): a run that leaves a process alive ends it, is red, and names the test file that started it. */
import { describeLeft, endMarked, LIMIT_OF_MARKS, MARK, newMark } from "./leftovers.mjs"

/** The exit code of a run that ended before this look did. */
const NOT_LOOKED = 3

export default function setup(project) {
  const mark = newMark()
  // Not in our own environment: vitest starts its workers with it, and ends them after this look, for which it gives them up to 60 s. They are not what a test leaves.
  project.provide(MARK, mark)
  return async () => {
    // `teardownTimeout` after the tests vitest ends the process with the code that is set then, and says an error of a teardown only after its workers have ended.
    // So the run is red until the look has found nothing, and what it finds is said here. Vitest never sets the code back.
    const before = process.exitCode
    if (!before) process.exitCode = NOT_LOOKED
    const left = await endMarked(mark)
    if (left.length > 0) {
      process.exitCode = 1
      console.error(`${describeLeft(left)}\n${LIMIT_OF_MARKS}`)
    } else if (process.exitCode === NOT_LOOKED) process.exitCode = before // else somebody else has made it red meanwhile
  }
}
