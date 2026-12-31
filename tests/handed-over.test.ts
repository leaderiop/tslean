import { execFile, spawn } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { expect, it } from "vitest"
import { outputOf } from "./support/run-command.mjs"

/** A script that prints a report and then calls `process.exit` loses the end of it when its reader is late (T-P6-714). */

/**
 * These call `process.exit` themselves, so often, and lose nothing by it (T-P6-723). A reason that was only read was wrong twice, so each has a row that runs it. Without their
 * ending, as a list is no test of a script (tests/affected-tests.test.ts takes the name of a file for one).
 */
const BY_THEMSELVES = Object.fromEntries(
  Object.entries({
    // The shared end of the scripts that may not wait for each line: heavy-killed.test.ts and test-record.test.ts run it.
    "lib/end-of-output": 1,
    // An option they do not know, in one line; and a signal, which ends them also while nobody reads.
    gate: 3,
    "gate-together": 3,
    // How it is used, before anything runs, and a signal, both below; else after `outputTaken` (heavy-killed.test.ts).
    heavy: 4,
    // A signal: check-slots below, qadi-snapshot in its own test file.
    "lib/check-slots": 1,
    "lib/qadi-snapshot": 1,
    // One line after what a census worker has printed, which its caller reads as it comes.
    "lib/worker-result": 2,
  }).map(([name, count]) => [`scripts/${name}.mjs`, count]),
)

it("a script that calls process.exit hands its lines over, or stands on the list of those that are shown to lose none", () => {
  const files = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard", "scripts/*.mjs", "scripts/**/*.mjs", "spec/scripts/*.mjs", "scripts/**/*.ts", "spec/scripts/*.ts"]).trim().split("\n")
  const texts = files.map((file) => ({ file, text: readFileSync(file, "utf8").replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, "") }))
  const without = texts.filter(({ text }) => !/^import "(?:\.\/|(?:\.\.\/)+scripts\/)(?:lib\/)?handed-over\.mjs";?$/m.test(text))
  expect(Object.fromEntries(without.map(({ file, text }) => [file, text.match(/\bprocess\.exit\(/g)?.length ?? 0]).filter(([, count]) => count !== 0))).toEqual(BY_THEMSELVES)
})

/** Runs `args` with Node into a pipe that nobody reads for 3 s. The pipe is one of the shell: Node throws away what a child of its own had printed when it ends unread. */
const late = (args: string[]) =>
  new Promise<{ code: unknown; text: string }>((resolve) => {
    const line = 'set -o pipefail; "$@" 2>&1 | { sleep 3; cat; }'
    execFile("bash", ["-c", line, "bash", process.execPath, ...args], { timeout: 50_000, maxBuffer: 1 << 26 }, (error, stdout) => resolve({ code: error?.code ?? 0, text: stdout }))
  })
it.each<[string, string[], RegExp]>([
  ["gate, an option it does not know", ["scripts/gate.mjs", "--no-such-option"], /^gate: Unknown option [^\n]*; node scripts\/gate\.mjs --help\n$/],
  ["gate, a check it does not know", ["scripts/gate.mjs", "--only", "nothing", "--asked-by", "HEAD", "--front", "first"], /^gate: there is no check nothing, so nothing ran; the checks are [^\n]*\n$/],
  ["gate-together, an option it does not know", ["scripts/gate-together.mjs", "--no-such-option"], /^together: Unknown option [^\n]*; node scripts\/gate-together\.mjs --help\n$/],
  ["heavy, how it is used", ["scripts/heavy.mjs", "--kind", "other"], /^heavy: usage: (?:[^\n]*\n){4}$/],
])("all of it arrives when the reader is late: %s", async (_title, args, whole) => {
  expect(await late(args)).toEqual({ code: 2, text: expect.stringMatching(whole) })
}, 60_000)
it("the end of a census worker whose server was killed: what it printed and its own line arrive", async () => {
  const script = `
    import { spawn } from "node:child_process"
    import { watchServers } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/worker-result.mjs")).href)}
    const end = watchServers()
    process.kill(spawn("sleep", ["60"]).pid, "SIGKILL")
    console.log("a result")
    await end()`
  expect(await late(["--input-type=module", "-e", script])).toEqual({ code: 137, text: expect.stringMatching(/^(?=[^]*a result\n)(?=[^]*the TypeScript server was ended by SIGKILL\n)/) })
}, 60_000)
it("a run that holds a slot ends by a signal, and frees it, also when it has printed more than anybody has read", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-handed-over-"))
  try {
    const script = `
      import { acquireSlot } from ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/check-slots.mjs")).href)}
      await acquireSlot({ dir: ${JSON.stringify(dir)}, slots: 1 })
      for (let i = 1; i <= 5000; i++) console.log("a line of the usual length in a report, and this is its number: " + i)
      setInterval(() => {}, 1000)`
    const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "ignore"] })
    try {
      const ended = new Promise((resolve) => child.on("exit", (code) => resolve(code)))
      const holds = () => readdirSync(dir).some((name) => name.startsWith("slot-"))
      for (const end = Date.now() + 30_000; !holds() && Date.now() < end; ) await new Promise((resolve) => setTimeout(resolve, 50))
      await new Promise((resolve) => setTimeout(resolve, 2000))
      expect({ holds: holds(), code: child.exitCode }).toEqual({ holds: true, code: null })
      child.kill("SIGTERM")
      expect(await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, 10_000, "still runs"))])).toBe(143)
      expect(holds()).toBe(false)
    } finally {
      child.kill("SIGKILL")
      child.stdout.destroy()
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}, 60_000)

/** What stands before the report: a child of Node with the same output that has printed. It says so by a file, whose name it gets. */
const child = (more: string) => `const child = (await import("node:child_process")).spawn(process.execPath, ["-e", 'console.log("from the child"); require("node:fs").writeFileSync(process.argv[1], ""); setTimeout(() => {}, 8000)', process.argv[2] + "-child"], { stdio: "inherit" })
  while (!(await import("node:fs")).existsSync(process.argv[2] + "-child")) await new Promise((done) => setTimeout(done, 20))
  ${more}`
it.each([
  ["no child", "", 0],
  ["a child with the same output that was killed", child(`child.kill("SIGKILL"); await new Promise((done) => child.once("exit", done))`), 1],
  ["a child with the same output that still lives", child(""), 1],
])("each line arrives when the reader is late, on both outputs, and the exit code stays: %s", async (_, before, more) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-handed-over-"))
  try {
    const script = path.join(dir, "report.mjs")
    writeFileSync(script, `import ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/handed-over.mjs")).href)}
  ${before}
  ;(await import("node:fs")).writeFileSync(process.argv[2], "")
  for (let i = 1; i <= 2000; i++) for (const say of [console.log, console.error]) say("a line of the usual length in a report, and this is its number: " + i)
  process.exit(3)`)
    const read = await new Promise<{ code: unknown; lines: number[] }>((resolve) => {
      execFile(process.execPath, [script, path.join(dir, "printed")], (error, stdout, stderr) => resolve({ code: error?.code, lines: [stdout, stderr].map((each) => each.split("\n").length - 1) }))
      // This process reads nothing before the report has begun, and for a while after that.
      const wait = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
      for (const end = Date.now() + 30_000; !existsSync(path.join(dir, "printed")) && Date.now() < end; ) wait(20)
      wait(2000)
    })
    expect(read).toEqual({ code: 3, lines: [2000 + more, 2000] })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}, 60_000)
