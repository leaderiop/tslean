/** The global setup of vitest (T-P6-452): a run that leaves a process alive ends it, is red, and names the test file that started it. */
import { describeLeft, endMarked, LIMIT_OF_MARKS, MARK, newMark } from "./leftovers.mjs"

export default function setup(project) {
  const mark = newMark()
  // Not in our own environment: vitest starts its workers with it, and ends them after this look, for which it gives them up to 60 s. They are not what a test leaves.
  project.provide(MARK, mark)
  return async () => {
    const left = await endMarked(mark)
    if (left.length > 0) {
      const message = `${describeLeft(left)}\n${LIMIT_OF_MARKS}`
      throw Object.assign(new Error(message), { stack: message })
    }
  }
}
