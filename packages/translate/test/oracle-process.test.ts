import { execFileSync, spawn as nodeSpawn } from "node:child_process"
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

/* T-P6-391: the oracle of these tests (`support/oracle-process.ts`) ends with the test process, also when that is killed
 * and also while the oracle computes; `afterAll` does not run then. The same for the oracle that `askBudgeted` keeps
 * running beside its replacement (T-TRK-03). The watchdog itself is tested in packages/drt/test/helper-ends.test.ts. */

interface Parent {
  readonly stderr: { on(event: "data", listener: (chunk: unknown) => void): void }
  on(event: "exit", listener: (code: number | null, signal: string | null) => void): void
  kill(signal: "SIGKILL"): boolean
}
const spawn = nodeSpawn as unknown as (command: string, args: readonly string[], options: { readonly stdio: readonly ["ignore", "ignore", "pipe"] }) => Parent
const run = execFileSync as unknown as (command: string, args: readonly string[], options: { readonly encoding: "utf8"; readonly stdio: readonly ["ignore", "pipe", "ignore"] }) => string
const chmod = chmodSync as unknown as (path: string, mode: number) => void
const host = (globalThis as unknown as { readonly process: { readonly execPath: string; kill(pid: number, signal: string): void } }).process

const SUPPORT = join(import.meta.dirname, "support/oracle-process.ts")
const dir = mkdtempSync(join(tmpdir(), "tsl-oracle-process-"))
const pidsFile = join(dir, "pids")
const helper = join(dir, "oracle")
// Busy for ever once it got a request; one that got none waits for its input.
writeFileSync(helper, `#!/bin/sh\nread -r line || exit 0\necho $$ >> ${pidsFile}\nwhile :; do :; done\n`)
chmod(helper, 0o755)

/** What a helper wrote down; nothing before its first line. */
const textOf = (file: string): string => {
  try {
    return readFileSync(file, "utf8")
  } catch {
    return ""
  }
}
const pids = (): number[] => textOf(pidsFile).split("\n").filter((l) => l !== "").map(Number)
const running = (pid: number): boolean => {
  try {
    return !run("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).startsWith("Z")
  } catch {
    return false
  }
}
const gone = (all: readonly number[]): Promise<void> => vi.waitFor(() => expect(all.filter(running)).toEqual([]), { timeout: 5000, interval: 50 })

function parent(body: string): { readonly child: Parent; readonly ended: Promise<{ readonly code: number | null; readonly signal: string | null }>; readonly errors: () => string } {
  const file = join(dir, "parent.mjs")
  writeFileSync(file, `import { existsSync } from "node:fs"
import { Oracle } from ${JSON.stringify(SUPPORT)}
const oracle = new Oracle(${JSON.stringify(helper)}, [], ${JSON.stringify(dir)})
const busy = async () => { while (!existsSync(${JSON.stringify(pidsFile)})) await new Promise((done) => setTimeout(done, 20)) }
${body}`)
  const child = spawn(host.execPath, ["--experimental-strip-types", "--no-warnings", file], { stdio: ["ignore", "ignore", "pipe"] })
  let errors = ""
  child.stderr.on("data", (chunk) => { errors += String(chunk) })
  return { child, ended: new Promise((done) => child.on("exit", (code, signal) => done({ code, signal }))), errors: () => errors }
}

afterEach(() => {
  for (const pid of pids()) {
    try {
      host.kill(pid, "SIGKILL")
    } catch {
      // gone, as the test asserts
    }
  }
  rmSync(pidsFile, { force: true })
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe("an oracle in an endless loop ends with its parent", { timeout: 60_000 }, () => {
  for (const [name, how, end] of [
    ["SIGKILL", "", { code: null, signal: "SIGKILL" }],
    ["a normal end", "process.exit(0)", { code: 0, signal: null }],
    ["a thrown error", `throw new Error("the test fails")`, { code: 1, signal: null }],
  ] as const) {
    it(name, async () => {
      const { child, ended } = parent(`void oracle.ask({}, 600000)\nawait busy()\n${how}`)
      try {
        await vi.waitFor(() => expect(pids()).toHaveLength(1), { timeout: 30_000, interval: 20 })
        if (name === "SIGKILL") child.kill("SIGKILL")
        expect(await ended).toEqual(end)
        await gone(pids())
      } finally {
        child.kill("SIGKILL")
      }
    })
  }
  it("a time-out: `restart` ends the busy one while the parent goes on", async () => {
    const { child, errors } = parent(`void oracle.ask({}, 600000)\nawait busy()\noracle.restart()\nconsole.error("restarted")`)
    try {
      await vi.waitFor(() => expect(errors()).toBe("restarted\n"), { timeout: 30_000, interval: 20 })
      await gone(pids())
    } finally {
      child.kill("SIGKILL")
    }
  })
  it("SIGKILL while a watched request diverges (T-TRK-03): it still runs after its first budget, and ends with the parent", async () => {
    const { child, ended, errors } = parent(`console.error(String(await oracle.askBudgeted({}, true)))`)
    try {
      await vi.waitFor(() => expect(errors()).toBe("null\n"), { timeout: 30_000, interval: 20 })
      expect(pids().filter(running)).toHaveLength(1)
      child.kill("SIGKILL")
      expect(await ended).toEqual({ code: null, signal: "SIGKILL" })
      await gone(pids())
    } finally {
      child.kill("SIGKILL")
    }
  })
})
