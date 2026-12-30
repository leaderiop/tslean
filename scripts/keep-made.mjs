/**
 * Runs a generator so that its run counts for the check-step that compares what it writes (T-P6-684):
 *
 *   node scripts/keep-made.mjs <check-step> -- <command…>
 *
 * The step runs the same command again and compares, so after a green generator it can only be green, for minutes. When the command ends with 0 and no input of
 * the step has moved meanwhile but the files that the command writes (its row in `MAKERS`), the step is recorded green for the tree as it is now, as if it had
 * run (scripts/lib/step-record.mjs). A later change of any input is another record; a red command or one that is ended leaves none. Whatever else keeps a
 * result from being recorded or used holds here too (`TSL_CHECK_FRESH`, GitHub CI, an input that cannot be read).
 *
 * It ends as the command does. Exit 2: usage.
 */
import { spawnSync } from "node:child_process"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { insideSlot, MAKERS, matchesAny } from "./lib/gate-rules.mjs"
import { unkept } from "./lib/generators.mjs"
import { openRecord, stepHash } from "./lib/step-record.mjs"

const say = (text) => console.log(`keep-made: ${text}`)
const [name, dashes, ...command] = process.argv.slice(2)
const maker = MAKERS.find(({ run }) => unkept(insideSlot(run)).step === name)
if (name === undefined || maker === undefined || dashes !== "--" || command.length === 0) {
  console.error("usage: node scripts/keep-made.mjs <check-step that a row of MAKERS names> -- <command…>")
  process.exit(2)
}

const root = process.cwd()
const file = `${name}.mjs`
const modulePath = path.resolve(root, "scripts/check-steps", file)
const { inputs } = await import(pathToFileURL(modulePath).href)
const written = maker.writes.map(([pattern]) => pattern)
/** A folder is declared without the slash that a pattern has at its end. */
const isWritten = (input) => matchesAny(written, input) || written.includes(`${input}/`)
/** The step without what the command writes. */
const others = {
  file, path: modulePath,
  inputs: (given) => {
    const all = typeof inputs === "function" ? inputs(given) : inputs
    return { ...all, files: all.files.filter((input) => !isWritten(input)) }
  },
}
/** The hash of the other inputs, or null with the reason said: then nothing is recorded. */
function hashOfOthers() {
  try {
    return stepHash(others, { root })
  } catch (error) {
    say(`${name} will not be recorded: ${error.message}`)
    return null
  }
}

const startedAt = Date.now()
const before = hashOfOthers()
const { status, signal, error } = spawnSync(command[0], command.slice(1), { stdio: "inherit" })
if (error !== undefined) {
  console.error(`keep-made: cannot start "${command[0]}": ${error.message}`)
  process.exit(127)
}
if (signal !== null) say(`${signal} ended ${command.join(" ")}`)
if (status === 0 && before !== null) {
  if (hashOfOthers() === before) {
    // The run began before the command: a red run of the step since then stands against the record (scripts/lib/marks.mjs).
    const times = [startedAt]
    const record = openRecord({ file, path: modulePath, inputs }, { root, read: false, now: () => times.shift() ?? Date.now() })
    record.settle(true)
    say(record.note === null ? `${name} counts as green for what was written` : `${name} is not recorded: ${record.note}`)
  } else say(`${name} is not recorded: one of its inputs has changed meanwhile`)
}
process.exitCode = status ?? 1
