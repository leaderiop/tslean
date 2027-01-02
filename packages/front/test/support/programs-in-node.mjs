import { readFileSync, writeFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { Worker } from "node:worker_threads"

/* The Node of `programs-in-node.ts`: it runs each of the files that it is asked for in a thread of its own, and writes what each one said. */

/** When a run is stopped, unless its program says otherwise: after so much processor time, in ms, or when it has stood still for so long. A
 * thread that waits for a processor stands still too: the limit is so long that it gets its little time on a busy machine. */
const PROCESSOR_MS = 20_000
const STILL_MS = 60_000
/** Less processor time than this, in ms, is standing still: a timer that wakes the thread for nothing needs some too. */
const NOTHING_MS = 100
const AT_ONCE = 4

const [, , from, to] = process.argv
const asked = JSON.parse(readFileSync(from, "utf8"))
const said = []

const run = ({ file, args, processorMs = PROCESSOR_MS, stillMs = STILL_MS }) => new Promise((done) => {
  const thread = new Worker(pathToFileURL(file), { argv: args, stdout: true, stderr: true })
  let output = ""
  let errors = ""
  let failed
  // The thread has ended, and both of its outputs have been read to their end.
  let open = 3
  const ended = () => {
    open -= 1
    if (open === 0) done(failed === undefined ? { output } : { failed: `${file} ${args.join(" ")}\n${failed}\n${errors}` })
  }
  thread.stdout.setEncoding("utf8").on("data", (text) => { output += text }).on("end", ended)
  thread.stderr.setEncoding("utf8").on("data", (text) => { errors += text }).on("end", ended)
  let worked = 0
  let since = performance.now()
  const limit = setInterval(async () => {
    // A thread that has ended, or has not begun, has no answer.
    const used = await thread.cpuUsage().then(({ user, system }) => (user + system) / 1000, () => 0)
    if (used > worked + NOTHING_MS) {
      worked = used
      since = performance.now()
    }
    if (used > processorMs) failed ??= `it did not end within ${processorMs} ms of processor time`
    else if (performance.now() - since > stillMs) failed ??= `it did not end, and stood still for ${stillMs} ms`
    else return
    thread.terminate()
  }, 250)
  thread.on("error", (error) => { failed = String(error?.stack ?? error) })
  thread.on("exit", (code) => {
    clearInterval(limit)
    if (failed === undefined && code !== 0) failed = `it ended with exit code ${code}`
    ended()
  })
})

let next = 0
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (next < asked.length) {
    const at = next++
    said[at] = await run(asked[at])
  }
}))
writeFileSync(to, JSON.stringify(said))
