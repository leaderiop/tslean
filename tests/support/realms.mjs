import { MessageChannel, receiveMessageOnPort, Worker } from "node:worker_threads"
import { afterAll } from "vitest"

/**
 * Programs of a test that run in a realm of their own (`node:vm`), in a thread of their own (T-P6-880).
 *
 * A realm is not enough. What V8 knows of all objects it knows for the whole thread: after one program has put an element on a prototype, in
 * whichever realm, each `push` of the thread takes a slow way, for good. In Node 22 that way goes through the list of all realms, and a realm
 * stays in it until the memory is cleaned up: with 2,000 of them, 200,000 pushes take 6.4 s in place of 6 ms. A worker of vitest keeps its thread
 * from one test file to the next one, so every file after such a program was slow, by how much no row could say.
 *
 * One thread for each test file that asks, begun by its first question. The answers are awaited in place, so a row stays as it was. Each program that has
 * ended is counted: if none ends for `stillMs`, the error names the one that runs.
 */
const STILL_MS = 100_000

const THREAD = new URL("./realms-thread.mjs", import.meta.url)

export function openRealms({ stillMs = STILL_MS } = {}) {
  let thread
  const begin = () => {
    const { port1, port2 } = new MessageChannel()
    /** Counts each program that has ended, and one more when what they said is there. */
    const count = new Int32Array(new SharedArrayBuffer(4))
    // (It has no options of the Node that began it: with `--input-type` a thread ends before it can say so.)
    const worker = new Worker(THREAD, { execArgv: [], workerData: { port: port2, count }, transferList: [port2] })
    worker.unref()
    port1.unref()
    return { worker, port: port1, count, next: 0 }
  }
  const answers = (programs) => {
    thread ??= begin()
    const { worker, port, count, next } = thread
    const all = next + programs.length + 1
    thread.next = all
    port.postMessage(programs.map((program) => (typeof program === "string" ? [program] : program)))
    let said
    for (let at = Atomics.load(count, 0); at !== all; at = Atomics.load(count, 0)) {
      if (at !== -1 && Atomics.wait(count, 0, at, stillMs) !== "timed-out") continue
      // (A thread can end after its answer: that is an answer.)
      said = at === -1 ? receiveMessageOnPort(port) : undefined
      if (said !== undefined) break
      thread = undefined
      void worker.terminate()
      if (at === -1) throw new Error("the thread of the realms has ended by itself")
      throw new Error(`no program ended for ${stillMs} ms. Number ${at - next + 1} of ${programs.length} runs:\n${String(programs[at - next]).slice(0, 2000)}`)
    }
    const { answers: given, failed } = (said ?? receiveMessageOnPort(port)).message
    if (failed !== undefined) throw new Error(failed)
    return given
  }
  return {
    answers,
    answer: (program) => answers([program])[0],
    end: async () => {
      const ending = thread?.worker.terminate()
      thread = undefined
      await ending
    },
  }
}

export function realmsApart(options) {
  const realms = openRealms(options)
  afterAll(() => realms.end())
  return realms
}
