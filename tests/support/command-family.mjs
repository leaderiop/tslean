import { existsSync, readdirSync, readFileSync } from "node:fs"

/** The programs that a command starts inherit this variable, also those in a session of their own. A command inside a command adds its own word. */
export const MARK = "TSL_TEST_COMMAND"

/** The processes with `mark`, and all that descend from them, but not this one. */
function family(mark) {
  const parents = new Map()
  const found = new Set()
  for (const pid of readdirSync("/proc").filter((name) => /^\d+$/.test(name) && name !== String(process.pid)).map(Number)) {
    try {
      // `<pid> (<name>) <state> <parent> ...`, and a name may hold anything.
      parents.set(pid, Number(readFileSync(`/proc/${pid}/stat`, "utf8").replace(/^.*\)\s+/s, "").split(" ")[1]))
      if (readFileSync(`/proc/${pid}/environ`, "utf8").split("\0").some((entry) => entry.startsWith(`${MARK}=`) && entry.includes(mark))) found.add(pid)
    } catch {} // It ended meanwhile, or it is another user's.
  }
  for (let size = -1; size !== found.size; ) {
    size = found.size
    for (const [pid, parent] of parents) if (found.has(parent)) found.add(pid)
  }
  return [...found]
}

const signal = (pids, name) => {
  for (const pid of pids) try { process.kill(pid, name) } catch {} // It ended meanwhile.
}

/** Ends them all, and answers how many. Each is stopped before the next look, so that none starts another one meanwhile. */
export function endFamily(mark) {
  if (!existsSync("/proc/self/environ")) return 0
  const stopped = new Set()
  for (;;) {
    const fresh = family(mark).filter((pid) => !stopped.has(pid))
    if (fresh.length === 0) break
    signal(fresh, "SIGSTOP")
    for (const pid of fresh) stopped.add(pid)
  }
  signal(stopped, "SIGKILL")
  const pause = new Int32Array(new SharedArrayBuffer(4))
  for (let i = 0; i < 500 && family(mark).length > 0; i++) Atomics.wait(pause, 0, 0, 10)
  return stopped.size
}
