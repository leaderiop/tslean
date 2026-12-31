/** The setup file of every vitest project (T-P6-452): what this test file starts from here on carries its name (scripts/lib/leftovers.mjs). */
import { appendFileSync } from "node:fs"
import path from "node:path"
import { expect, inject } from "vitest"

// A run alone (scripts/lib/test-record-run.mjs) has no global setup; its mark is in the environment.
const run = inject("TSL_RUN_MARK") ?? process.env.TSL_RUN_MARK?.split(":")[0]
const file = path.relative(process.cwd(), expect.getState().testPath ?? "?")
if (run) process.env.TSL_RUN_MARK = `${run}:${file}`
// In a run that compares the records: which files share this process, in their order (scripts/lib/net.mjs, T-P6-749).
const mix = inject("TSL_MIX")
if (mix) appendFileSync(mix, `${process.pid} ${file}\n`)
