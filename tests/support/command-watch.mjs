import { spawn } from "node:child_process"
import { writeSync } from "node:fs"
import { processTime } from "../../packages/drt/src/given-time.ts"
import { endFamily, wordsOf } from "./command-family.mjs"

/**
 * The process between a test and its command when the limit is time of the processor (T-P6-869). `runCommand` starts it, since the test itself is blocked:
 *
 *   node command-watch.mjs '{"mark","processorMs","stillMs"}' <command> <arguments>
 *
 * It hands the three streams on, reads what the command and its descendants were given, and writes how it ended to descriptor 3.
 *
 * A command is stopped when it has USED `processorMs`, or when it STANDS STILL: over `stillMs` on the clock it used the processor or waited for it less than
 * a hundredth of that time. Waiting for a processor that others have is no standing still, so a busy machine alone stops nothing. A command that looks
 * for something once a second stands still too, and one that looks without a pause is stopped by what it uses.
 */
const STILL_PART = 0.01
const LOOK_MS = 250

/** The rule. What it gives is called with the clock (ms) and the account of the command (`null`: the system does not say), and answers why the command is stopped, or null. */
export function watchOf({ processorMs, stillMs }, begin) {
  let last = { used: 0, queued: 0 }
  let wanted = 0
  let since = begin
  return (now, time) => {
    if (time !== null) {
      // The account falls when a child or a thread ends: what it had is missing for a moment, or for good. A fall is no work undone.
      wanted += Math.max(0, time.used - last.used) + Math.max(0, time.queued - last.queued)
      last = time
    }
    if (time !== null && time.used >= processorMs) return `used ${processorMs / 1000} s of processor time and was killed`
    if (wanted >= stillMs * STILL_PART) [wanted, since] = [0, now]
    return now - since >= stillMs ? `stood still for ${stillMs / 1000} s and was killed` : null
  }
}

function watch({ mark, ...limits }, command, args) {
  const end = (how) => {
    writeSync(3, JSON.stringify(how))
    process.exit(0)
  }
  const child = spawn(command, args, { stdio: ["inherit", "pipe", "pipe"] })
  let stopped
  child.stdout.pipe(process.stdout)
  child.stderr.pipe(process.stderr)
  child.on("error", (error) => end({ why: `was not started: ${error.message}` }))
  // Not `exit`: a child of the command may hold its output open, and the test waits for the end of that. After a stop it is what the command had still written.
  child.on("close", (code, signal) => end(stopped ?? (signal === null ? { code } : { why: `was ended by ${signal}` })))
  const look = watchOf(limits, performance.now())
  const looks = setInterval(() => {
    const why = look(performance.now(), processTime(child.pid))
    if (why === null) return
    clearInterval(looks)
    const isThere = child.exitCode === null && child.signalCode === null
    stopped = { why, others: wordsOf(endFamily(mark), isThere ? 1 : 0) }
    setTimeout(() => end(stopped), 5_000)
  }, LOOK_MS)
}

if (process.argv[1] === import.meta.filename) {
  const [settings, command, ...args] = process.argv.slice(2)
  watch(JSON.parse(settings), command, args)
}
