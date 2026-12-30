import { execFile } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { expect, it } from "vitest"
import { outputOf } from "./support/run-command.mjs"

/** A script that prints a report and then calls `process.exit` loses the end of it when its reader is late (T-P6-714). */

/** These print a few lines at most before `process.exit`: how they are used, one refusal, or what was skipped. */
const FEW_LINES = [
  "scripts/canary-known.mjs",
  "scripts/check-lean-axioms.mjs",
  "scripts/compare-outputs.mjs",
  "scripts/gate-together.mjs",
  "scripts/gate.mjs",
  "scripts/gen-lean-tokens.mjs",
  "scripts/gen-lookalikes.mjs",
  "scripts/heavy.mjs",
  "scripts/lib/check-slots.mjs",
  "scripts/lib/output-worker.mjs",
  "scripts/lib/qadi-snapshot.mjs",
  "scripts/lib/shared-modules-run.mjs",
  "scripts/lib/worker-result.mjs",
  "scripts/mutation-demo.mjs",
  "scripts/mutation-guard-census.mjs",
  "scripts/qadi-census.mjs",
  "scripts/qadi-pin.mjs",
  "scripts/random-unions.mjs",
  "scripts/run-generators.mjs",
  "scripts/spec-changes-compare.mjs",
  "scripts/take-made.mjs",
  "scripts/test-record.mjs",
  "scripts/tests-of-packages.mjs",
  "scripts/throw-free.mjs",
  "scripts/tsl-census-against-node.mjs",
]
/** It waits for its output at its end, since its workers would wait for a blocked one. Its row is in test-record.test.ts. */
const WAITS_AT_ITS_END = "scripts/lib/test-record-run.mjs"

it("a script that calls process.exit hands its lines over, or is known to print only a few", () => {
  const files = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard", "scripts/*.mjs", "scripts/**/*.mjs"]).trim().split("\n")
  const texts = files.map((file) => ({ file, text: readFileSync(file, "utf8") })).filter(({ text }) => /\bprocess\.exit\(/.test(text))
  const without = texts.filter(({ text }) => !/^import "\.\/(?:lib\/)?handed-over\.mjs";?$/m.test(text)).map(({ file }) => file)
  expect([...new Set(without)].sort()).toEqual([...FEW_LINES, WAITS_AT_ITS_END].sort())
})

it("each line arrives when the reader is late, on both outputs, and the exit code stays", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "tsl-handed-over-"))
  try {
    const script = path.join(dir, "report.mjs")
    const lines = `for (let i = 1; i <= 2000; i++) for (const say of [console.log, console.error]) say("a line of the usual length in a report, and this is its number: " + i)
      ;(await import("node:fs")).writeFileSync(process.argv[2], "")
      process.exit(3)`
    const read = async (text: string) => {
      writeFileSync(script, text)
      const printed = path.join(dir, `printed-${Math.random()}`)
      return new Promise<{ code: unknown; lines: number[] }>((resolve) => {
        execFile(process.execPath, [script, printed], (error, stdout, stderr) => resolve({ code: error?.code, lines: [stdout, stderr].map((each) => each.split("\n").length - 1) }))
        // This process reads nothing meanwhile.
        const end = Date.now() + 3000
        while (Date.now() < end) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
      })
    }
    expect(await read(`import ${JSON.stringify(pathToFileURL(path.resolve("scripts/lib/handed-over.mjs")).href)}\n${lines}`)).toEqual({ code: 3, lines: [2000, 2000] })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
