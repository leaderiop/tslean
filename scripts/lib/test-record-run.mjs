/**
 * Runs one test file in a process of its own, for a measurement of what it reads (T-P6-374; started by
 * `measure` of scripts/lib/test-record.mjs under the tracer). `node test-record-run.mjs <file> <settings>`.
 *
 * `npx vitest run <file>` would not do: it looks for test files by the patterns of vitest.config.ts first, so every
 * test file would seem to read every test folder. Here vitest gets the one file and the settings of its project, which
 * the caller took from vitest.config.ts; that file is a part of every key.
 *
 * Exit code 0: every test that ran passed, and at least one ran (else vitest calls the file skipped, or failed). The last line of the output is the counts, as JSON.
 */
import { subscribe } from "node:diagnostics_channel"
import path from "node:path"
import { createVitest } from "vitest/node"
import { sharing } from "./shared-modules-plugin.mjs"

const [file, settings] = process.argv.slice(2)
const { tags, project: _project, ...test } = JSON.parse(settings)
if (tags !== undefined) {
  const { gherkinTags } = await import("@effect-cucumber/vitest")
  test.tags = [...gherkinTags(tags, { cwd: process.cwd() })]
}
const shared = sharing(process.env.TSL_TEST_MODULES)
delete process.env.TSL_TEST_MODULES // no test can see it
// Vitest ends a worker and then waits for the end of its output. A program that a test left alive can hold that open for as long as it lives, and those that look for
// such programs (scripts/lib/test-record.mjs) begin when this process has ended: a worker that has ended gets a moment for its last lines.
subscribe("child_process", ({ process: worker }) => worker.once("exit", () => setTimeout(() => [worker.stdout, worker.stderr].forEach((stream) => stream?.destroy()), 1000).unref()))
const vitest = await createVitest("test", { ...test, config: false, watch: false, run: true, cache: false, reporters: ["default"], include: [], maxWorkers: 1, fileParallelism: false, ...shared.test }, shared.vite)
await vitest.standalone()
const { testModules, unhandledErrors } = await vitest.runTestSpecifications([vitest.getRootProject().createSpecification(path.resolve(file))], false)
const counts = { passed: 0, failed: 0, skipped: 0 }
for (const module of testModules) for (const each of module.children.allTests()) counts[each.result().state] = (counts[each.result().state] ?? 0) + 1
const green = unhandledErrors.length === 0 && testModules.length === 1 && testModules[0].state() === "passed" && counts.failed === 0
await vitest.close()
// Green at the second try is not what another run with the same inputs has to do: the caller keeps no record of it.
const retried = testModules.flatMap((module) => [...module.children.allTests()]).filter((each) => (each.diagnostic()?.retryCount ?? 0) > 0).length
console.log(JSON.stringify({ ...counts, retried }))
// The output is a socket, full after about 170 lines when the caller is late to read. The rest waits in this process, and its end would throw it away: a green file
// was red without its totals (T-P6-714).
await Promise.all([process.stdout, process.stderr].map((stream) => new Promise((done) => stream.write("", () => done()))))
// A test may leave a handle open; vitest ends its own run the same way.
process.exit(green ? 0 : 1)
