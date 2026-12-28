/** The setup file of every vitest project (T-P6-452): what this test file starts from here on carries its name (scripts/lib/leftovers.mjs). */
import path from "node:path"
import { expect } from "vitest"

const run = process.env.TSL_RUN_MARK?.split(":")[0]
if (run) process.env.TSL_RUN_MARK = `${run}:${path.relative(process.cwd(), expect.getState().testPath ?? "?")}`
