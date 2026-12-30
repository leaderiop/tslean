import { spawn } from "node:child_process"
import { describe, expect, it } from "vitest"
import { whenRead } from "../scripts/lib/last-words.mjs"

/** More than one read of a pipe takes, so that a part is still in it when the process has ended. */
const LONG = 60_000

/** What had been read of the output when the end was reported, for a shell that runs `script`. The output is taken from the pipe only
 * from the `exit` of the process on, as when this process is busy with other work.
 * The shell has a process group of its own, whose number `started` is given. */
const heard = (script: string, bound?: number, started?: (group: number) => void) =>
  new Promise<{ code: number | null; length: number }>((resolve) => {
    const child = spawn("sh", ["-c", script], { detached: true, stdio: ["ignore", "pipe", "ignore"] })
    started?.(child.pid as number)
    let length = 0
    child.on("exit", () => child.stdout.on("data", (chunk: Buffer) => { length += chunk.length }))
    whenRead(child, (code: number | null) => resolve({ code, length }), bound)
  })

describe("whenRead: the end of a child, with all that it said (T-P6-532)", () => {
  it("what is still in the pipe when the process has ended is read first", async () => {
    expect(await heard(`head -c ${LONG} /dev/zero; exit 3`)).toEqual({ code: 3, length: LONG })
  })

  it("a process that it left behind, which has the pipe too, is waited for no longer than the bound", async () => {
    // The row ends long before `sleep` would, and then ends it: a test file that leaves a process alive is red (T-P6-452).
    const from = performance.now()
    let group = 0
    try {
      expect(await heard("sleep 20 & printf said", 300, (its) => { group = its })).toEqual({ code: 0, length: 4 })
      expect(performance.now() - from).toBeLessThan(15_000)
    } finally {
      // Throws when nothing was left behind: then the row has shown nothing.
      if (group > 0) process.kill(-group, "SIGKILL")
    }
  }, 30_000)
})
