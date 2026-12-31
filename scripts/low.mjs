#!/usr/bin/env node
/**
 * Runs a command by hand beside the work that somebody waits for (T-P6-706):
 *
 *   node scripts/low.mjs [--memory <GiB>] -- <command>
 *
 * It gets a low weight of the processor and a limit on its memory, 16 GiB and no swap. The kernel ends the whole command at the limit, the exit code is 137 and the
 * last line says why. On 2026-12-30 a script that was started without a limit took 68 GiB, beside a landing.
 */
// The command has the same output: when it has filled the pipe, the last line has to wait for the reader.
import "./lib/handed-over.mjs"
import { spawn } from "node:child_process"
import os from "node:os"
import { parseArgs } from "node:util"
import { describeDeath, diedOfMemory, endScope, killTree, machineMemory, MEMORY_LIMITS, OUT_OF_MEMORY, scoped, watchTree } from "./lib/memory-scope.mjs"

const USAGE = "low: usage: node scripts/low.mjs [--memory <GiB>] -- <command>"
const refuse = (why) => {
  console.error(`low: ${why}\n${USAGE}`)
  process.exit(2)
}

const split = process.argv.indexOf("--")
const command = split < 0 ? [] : process.argv.slice(split + 1)
if (command.length === 0) refuse("no command after --")
let asked
try {
  asked = parseArgs({ args: process.argv.slice(2, split), options: { memory: { type: "string", default: String(MEMORY_LIMITS.suite) } } }).values.memory
} catch (error) {
  refuse(error.message)
}
if (!(Number(asked) > 0 && Number(asked) <= MEMORY_LIMITS.full)) refuse(`--memory is a number of GiB above 0 and at most ${MEMORY_LIMITS.full}, not "${asked}"`)
const limit = Math.min(Number(asked), machineMemory())

const scope = scoped(limit, { low: true, command })
const [program, ...args] = [...(scope?.words ?? []), ...command]
const child = spawn(program, args, { stdio: "inherit" })
child.on("error", (error) => {
  console.error(`low: cannot start "${command[0]}": ${error.message}`)
  process.exit(127)
})
let death = null // `{ peak }` of a command that died of its memory
if (child.pid !== undefined) {
  const { pid } = child
  if (scope === null) {
    console.error("low: no scope of systemd here: its processes are added up twice a second, and it has the normal weight")
    watchTree(pid, { limit, over: (peak) => {
      death = { peak }
      killTree(pid)
    } })
  }
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => (scope === null ? killTree(pid) : endScope(scope.unit)))
}
child.on("exit", async (status, signal) => {
  const code = status ?? 128 + os.constants.signals[signal]
  if (scope !== null) death = await diedOfMemory(scope.unit, code === OUT_OF_MEMORY)
  if (death !== null) console.error(`low: ${describeDeath({ limit, peak: death.peak, live: null })} With another limit: --memory <GiB>.`)
  process.exit(death === null ? code : OUT_OF_MEMORY)
})
