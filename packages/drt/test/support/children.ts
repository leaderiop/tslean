import { execFileSync } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"

/** A process and its command line. */
export interface Child {
  readonly pid: number
  readonly args: string
}
const ps = (...args: readonly string[]): string => (execFileSync as unknown as (command: string, args: readonly string[], options: { readonly encoding: "utf8" }) => string)("ps", args, { encoding: "utf8" })

/** The children of `pid`, a process that runs (T-P6-404). Linux names them, so a test sees nothing of the other processes of the
 * machine: neither can one of another worktree make it red, nor does its result depend on them. Elsewhere all are listed. */
export function childrenOf(pid: number): readonly Child[] {
  let named: string[]
  try {
    named = (readdirSync(`/proc/${pid}/task`) as readonly string[]).flatMap((task) => readFileSync(`/proc/${pid}/task/${task}/children`, "utf8").split(" ").filter((child) => child !== ""))
  } catch {
    const all = ps("-A", "-o", "pid=", "-o", "ppid=", "-o", "args=").split("\n").map((line) => line.trim().split(/\s+/))
    return all.filter(([, parent]) => parent === String(pid)).map(([child, , ...args]) => ({ pid: Number(child), args: args.join(" ") }))
  }
  if (named.length === 0) return []
  try {
    return ps("-o", "pid=", "-o", "args=", "-p", named.join(",")).split("\n").filter((line) => line !== "").map((line) => {
      const [child, ...args] = line.trim().split(/\s+/)
      return { pid: Number(child), args: args.join(" ") }
    })
  } catch {
    // All of them have ended in the meantime.
    return []
  }
}
