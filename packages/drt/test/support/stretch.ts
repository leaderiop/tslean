import { Worker } from "node:worker_threads"

/** By how much the tests of the runner stretch their bounds on a busy machine (T-TRK-24): what the runner waits for is a worker thread, so
 * the measure is how long one takes to start and answer, now and in this process. The 1-minute load said the same less directly, and
 * whoever reads it depends on every other process of the machine, so a check could never reuse the result (T-P6-404).
 *
 * 13 to 20 ms with a processor to itself; 240 to 340 ms with 16 busy processes on the same one. */
const UNDISTURBED_MS = 20
/** A generous floor: a stall can begin after the measurement. */
const FLOOR = 4
const CAP = 16

/** The factor for the slowest of the `answers` (ms). */
export const stretchOf = (answers: readonly number[]): number => Math.min(CAP, Math.max(FLOOR, Math.ceil(Math.max(...answers) / UNDISTURBED_MS)))

const answer = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const startedAt = performance.now()
    const worker = new Worker(`require("node:worker_threads").parentPort.postMessage(0)`, { eval: true })
    worker.on("message", () => resolve(performance.now() - startedAt))
    worker.on("error", reject)
  })

export async function measuredStretch(): Promise<number> {
  const answers: number[] = []
  for (let i = 0; i < 3; i += 1) answers.push(await answer())
  return stretchOf(answers)
}
