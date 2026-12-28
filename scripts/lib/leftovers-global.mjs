/** The global setup of vitest (T-P6-452): a run that leaves a process alive ends it, is red, and names the test file that started it. */
import { describeLeft, endMarked, LIMIT_OF_MARKS, MARK, newMark } from "./leftovers.mjs"

export default function setup() {
  const mark = newMark()
  process.env[MARK] = mark
  return async () => {
    delete process.env[MARK]
    const left = await endMarked(mark)
    if (left.length > 0) {
      const message = `${describeLeft(left)}\n${LIMIT_OF_MARKS}`
      throw Object.assign(new Error(message), { stack: message })
    }
  }
}
