/**
 * Check-steps side by side in the full check (scripts/run-check.mjs, T-P6-493). A module says where it may run with `export const lane`:
 *
 * - without it: among the Lake builds, one after the other in the order of the names. Only there may a step write into `.lake/build`.
 * - "beside-builds": while Lake builds. Such a step neither reads nor writes what is built, nor any other file of the repository that another step writes.
 * - "beside-tests": after the builds, while the tests run. It reads what is built, and writes nothing that a test reads.
 *
 * With `export const judgedBy = "<test file>"` the module only runs that test file, for `--step` and the gate. The tests of the full check run or reuse it anyway.
 */
import { spawn } from "node:child_process"
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { killTree } from "./memory-scope.mjs"

export const STEP_LANES = ["beside-builds", "beside-tests"]

const running = new Set()

/** Notes a child of the check, so that `endRunning` finds it while it runs. */
export function tracked(child) {
  running.add(child)
  child.on("close", () => running.delete(child))
  child.on("error", () => running.delete(child))
  return child
}

/** Ends every noted child with all that it started. Without it a red step would end the check, and what ran beside it would go on without the slot. */
export function endRunning() {
  for (const child of running) if (child.exitCode === null && child.signalCode === null && child.pid !== undefined) killTree(child.pid)
  running.clear()
}

/**
 * `run()` of the module at `file` in a process of its own, since it may block the one it is called in. Resolves to `{ returned, status, output }`:
 * `returned` is what `run()` gave when that is a number, else undefined; `status` is 0 when the step is green; `output` is all that it wrote.
 */
export async function runApart(file) {
  // Into a file: a program that throws loses what a pipe has not taken yet, and that is what says why. It also keeps the order of the two streams.
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-step-"))
  const written = openSync(path.join(dir, "output"), "a+")
  const child = tracked(spawn(process.execPath, [path.join(import.meta.dirname, "step-child.mjs"), file], { stdio: ["ignore", written, written, "pipe"], env: process.env }))
  let answer = ""
  child.stdio[3].on("data", (chunk) => (answer += chunk))
  try {
    const { code, signal } = await new Promise((resolve, reject) => child.on("error", reject).on("close", (code, signal) => resolve({ code, signal })))
    const returned = answer === "" ? undefined : (JSON.parse(answer) ?? undefined)
    const output = readFileSync(path.join(dir, "output"), "utf8")
    return { returned, status: signal !== null ? 128 : returned || code, output: signal === null ? output : `${output}run-check: ${path.basename(file)} was ended by ${signal}\n` }
  } finally {
    closeSync(written)
    rmSync(dir, { recursive: true, force: true })
  }
}

/** @typedef {{ passed: number, failed: number, skipped: number }} Counts */

/** The test files with a test that ran and that a full check found green: from a record, alone, or in vitest. `flakes`: every red one was green when it ran again alone.
 * @param {{ reused: Map<string, Counts>, alone: Map<string, Counts>, results: Map<string, { green: boolean, counts: Counts }>, flakes?: boolean }} seen */
export const greenFiles = ({ reused, alone, results, flakes = false }) =>
  new Set([...reused, ...alone, ...[...results].filter(([, { green }]) => green || flakes).map(([file, { counts }]) => [file, counts])].filter(([, { passed }]) => passed > 0).map(([file]) => file))

/** Why a step with `judgedBy` is red after the tests, or null. An excluded file and one whose failure is known are not green. */
export function judgeByTests(file, green, knownFailures) {
  if (knownFailures.some(({ id }) => id.startsWith(`${file} > `))) return `${file} is in the list of known failures`
  return green.has(file) ? null : `the tests of this check did not find ${file} green`
}
