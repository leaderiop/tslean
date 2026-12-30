/**
 * The global setup of vitest: a run outside the queue gets a scope of its own before its workers start, with a low weight unless a landing waits for it (T-P6-447),
 * and with a limit on its memory (T-P6-706).
 */
import { limitHere, MEMORY_LIMITS } from "./memory-scope.mjs"

/** The least a run may take: records of one file differ up to 25 times (0.2 to 5.0 GiB), by what it found made already. */
const LEAST = 8

/** What the `workers` largest of these files took at most, twice, in GiB, between the least and what a suite of the queue may take; that much too when one is not known. `needs` in MiB. */
export const limitFor = (needs, workers) =>
  needs.length === 0 || needs.includes(null)
    ? MEMORY_LIMITS.suite
    : Math.min(MEMORY_LIMITS.suite, Math.max(LEAST, (2 * [...needs].sort((a, b) => b - a).slice(0, workers).reduce((sum, one) => sum + one, 0)) / 1024))

/** The limit for the test files that this run of vitest will take. */
async function limitOf(project) {
  const { vitest } = project
  if (vitest.filenamePattern === undefined) return MEMORY_LIMITS.suite
  const { readRecords, recordDirectory } = await import("./test-record.mjs")
  const { default: path } = await import("node:path")
  const directory = recordDirectory()
  if (directory === null) return MEMORY_LIMITS.suite
  const files = new Set((await vitest.globTestSpecifications(vitest.filenamePattern)).map(({ moduleId }) => path.relative(project.config.root, moduleId)))
  const needs = [...files].map((file) => readRecords(directory, file).reduce((most, { memory }) => Math.max(most ?? 0, memory ?? 0) || null, null))
  return limitFor(needs, vitest.config.maxWorkers)
}

/** Vitest gives the first argument, a row the second. */
export default async function setup(project, limit = limitHere) {
  if (process.env.GITHUB_ACTIONS === undefined) await limit(() => limitOf(project))
}
