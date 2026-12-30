/**
 * Runs a generator and keeps its answer by the content of what it read, when it moved nothing (T-P6-718, scripts/lib/made-record.mjs). scripts/gate-together.mjs and
 * scripts/run-generators.mjs start it, inside the place that the generator has in the queue. Ends as the generator did.
 *
 *   node scripts/make-recorded.mjs <what it may write, as JSON> <command> [<word>...]
 */
import { runRecorded } from "./lib/made-record.mjs"

const [patterns, ...command] = process.argv.slice(2)
const { code, kept } = await runRecorded({ root: process.cwd(), command, patterns: JSON.parse(patterns) })
if (kept !== true) console.log(`make-recorded: this answer is not kept: ${kept}`)
process.exitCode = code
