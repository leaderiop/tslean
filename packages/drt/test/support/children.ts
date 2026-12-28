import { readFileSync, readdirSync } from "node:fs"
import { outputOf, runCommand } from "../../../../tests/support/run-command.mjs"

/** A process and its command line. */
export interface Child {
  readonly pid: number
  readonly args: string
}

/** The children of `pid`, a process that runs (T-P6-404). Linux names them, so a test sees nothing of the other processes of the
 * machine: neither can one of another worktree make it red, nor does its result depend on them. Elsewhere all are listed. */
export function childrenOf(pid: number): readonly Child[] {
  let named: string[]
  try {
    named = (readdirSync(`/proc/${pid}/task`) as readonly string[]).flatMap((task) => readFileSync(`/proc/${pid}/task/${task}/children`, "utf8").split(" ").filter((child) => child !== ""))
  } catch {
    const all = outputOf("ps", ["-A", "-o", "pid=", "-o", "ppid=", "-o", "args="]).split("\n").map((line) => line.trim().split(/\s+/))
    return all.filter(([, parent]) => parent === String(pid)).map(([child, , ...args]) => ({ pid: Number(child), args: args.join(" ") }))
  }
  if (named.length === 0) return []
  // Exit code 1 and no line: all of them have ended in the meantime.
  return runCommand("ps", ["-o", "pid=", "-o", "args=", "-p", named.join(",")]).stdout.split("\n").filter((line) => line !== "").map((line) => {
    const [child, ...args] = line.trim().split(/\s+/)
    return { pid: Number(child), args: args.join(" ") }
  })
}
