import { createContext, runInContext } from "node:vm"
import { workerData } from "node:worker_threads"

/* The thread of realms.mjs. */

const { port, count } = workerData

const answerOf = (scripts) => {
  const realm = createContext({})
  let said
  for (const script of scripts) said = runInContext(script, realm)
  return said
}

const step = () => {
  Atomics.add(count, 0, 1)
  Atomics.notify(count, 0)
}

// A question that waits for a thread that has ended is told so, and does not wait for its limit.
process.on("exit", () => {
  Atomics.store(count, 0, -1)
  Atomics.notify(count, 0)
})

port.on("message", (programs) => {
  const said = []
  let failed
  for (const scripts of programs) {
    try {
      said.push(answerOf(scripts))
    } catch (error) {
      // (A program can throw anything.)
      failed ??= `${String(error?.stack ?? error)}\nin the program:\n${scripts.join("\n").slice(0, 2000)}`
    }
    step()
  }
  try {
    port.postMessage(failed === undefined ? { answers: said } : { failed })
  } catch (error) {
    port.postMessage({ failed: `an answer cannot leave the thread: ${error}` })
  }
  step()
})
