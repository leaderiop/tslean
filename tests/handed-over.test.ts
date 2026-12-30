import { execFile } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { expect, it } from "vitest"
import { outputOf } from "./support/run-command.mjs"

/** A script that prints a report and then calls `process.exit` loses the end of it when its reader is late (T-P6-714). */

/**
 * These print a few lines at most before `process.exit`: how they are used, one refusal, or what was skipped. Without their ending, as a list is no test of a script
 * (tests/affected-tests.test.ts takes the name of a file for one).
 */
const FEW_LINES = [
  "canary-known",
  "check-lean-axioms",
  "compare-outputs",
  "gate-together",
  "gate",
  "gen-lean-tokens",
  "gen-lookalikes",
  "heavy",
  "lib/check-slots",
  "lib/output-worker",
  "lib/qadi-snapshot",
  "lib/shared-modules-run",
  "lib/worker-result",
  "low",
  "mutation-demo",
  "mutation-guard-census",
  "qadi-census",
  "qadi-pin",
  "random-unions",
  "run-generators",
  "spec-changes-compare",
  "take-made",
  "test-record",
  "tests-of-packages",
  "throw-free",
  "tsl-census-against-node",
].map((name) => `scripts/${name}.mjs`)
/** These print a line for each finding, and there are few. */
const FEW_FINDINGS = ["check-contracts", "check-doc-examples", "check-ir-doc", "check-source-maps", "check-subset-rules"].map((name) => `spec/scripts/${name}.mjs`)
/** It waits for its output at its end, since its workers would wait for a blocked one. Its row is in test-record.test.ts. */
const WAITS_AT_ITS_END = "scripts/lib/test-record-run.mjs"

it("a script that calls process.exit hands its lines over, or is known to print only a few", () => {
  const files = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard", "scripts/*.mjs", "scripts/**/*.mjs", "spec/scripts/*.mjs"]).trim().split("\n")
  const texts = files.map((file) => ({ file, text: readFileSync(file, "utf8") })).filter(({ text }) => /\bprocess\.exit\(/.test(text))
  const without = texts.filter(({ text }) => !/^import "\.\/(?:lib\/)?handed-over\.mjs";?$/m.test(text)).map(({ file }) => file)
  expect([...new Set(without)].sort()).toEqual([...FEW_LINES, ...FEW_FINDINGS, WAITS_AT_ITS_END].sort())
})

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
