/**
 * Runs one check-step module in a process of its own: `node step-child.mjs <module>`. scripts/run-check.mjs starts it, so that steps can run side by
 * side: their `run()` blocks the process it is called in. What `run()` returned goes to file descriptor 3 as JSON, because only an explicit 0 makes a
 * record; a step that throws or sets an exit code ends this process with one.
 */
import "./handed-over.mjs"
import { writeSync } from "node:fs"
import { pathToFileURL } from "node:url"

const { run } = await import(pathToFileURL(process.argv[2]).href)
const returned = await run()
writeSync(3, JSON.stringify(typeof returned === "number" ? returned : null))
process.exit()
