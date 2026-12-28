/** How long (ms) an output may stay open after the end of the process: something that it started has it too. */
const STILL_OPEN = 2000

/** Calls `then(code, signal)` when the process `child` has ended and all that it wrote has been read. `exit` promises only the
 * first: its last words can still be in the pipe. What it started can keep the pipe open, so the wait has an end: `bound` ms. */
export function whenRead(child, then, bound = STILL_OPEN) {
  child.on("exit", (code, signal) => {
    const late = setTimeout(done, bound)
    child.on("close", done)
    function done() {
      clearTimeout(late)
      child.off("close", done)
      then(code, signal)
    }
  })
}
