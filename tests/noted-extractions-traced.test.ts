import { mkdtempSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, expect, it, vi } from "vitest"
import { askedOf } from "../scripts/lib/noted-extractions.mjs"
import { buildTracer, readLog, runAlone, testFiles, withScratch } from "../scripts/lib/test-record.mjs"

/**
 * T-P6-520, the row of tests/noted-extractions.test.ts that starts the tracer. A traced process cannot trace, so this file has a list of what it reads in
 * scripts/lib/declared-inputs.mjs, and the other rows keep the list that the tracer makes (T-P6-691).
 */
vi.setConfig({ testTimeout: 120_000 })

const REPO = path.resolve(import.meta.dirname, "..")
const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "tsl-noted-")))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

it.runIf(process.platform === "linux")("the notes of the front end are kept by a test of this repository that imports the front end itself, from the process that runs it", async () => {
  const file = "packages/smt/test/exponentiation.test.ts"
  const settings = (await testFiles(REPO)).get(file)!
  const run = await withScratch(REPO, () => runAlone({ root: REPO, file, settings, tracer: buildTracer(dir) }))
  expect(run.green, run.output).toBe(true)
  const { loading } = readLog(run.log!, { root: REPO, own: [run.own], gitFolders: [], tools: [] })
  const says = (what: "serves" | "loaded" | "answer") => [...run.notes!].filter(([, threads]) => (threads as Record<string, unknown>[][]).flat().some((event) => event[what] !== undefined)).map(([pid]) => pid)
  // Vitest reads the modules in one process and runs the test in another.
  expect(says("serves")).toHaveLength(1)
  expect(says("loaded")).toHaveLength(1)
  expect(says("answer")).toEqual(says("loaded"))
  expect(says("loaded")).not.toEqual(says("serves"))
  const asked = askedOf(run.notes!, loading!, 1e9)
  expect(asked).toMatchObject({ requests: [{ hash: expect.stringMatching(/^[0-9a-f]{64}$/) }] })
})
