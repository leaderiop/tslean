/**
 * Runs the generators that the changes since <base> (main) ask for, in the order of `MAKERS` (scripts/lib/gate-rules.mjs), and takes one place in the queue
 * of heavy runs for all of them (T-P6-670, PROTOCOL §9.2):
 *
 *   node scripts/run-generators.mjs [<base>]
 *
 * What counts as changed is asked again before each one, since one reads what another wrote. When none is asked for at the start, no place is taken.
 * The first one that is red ends the command with its exit code. Nothing is committed: the caller reads what has moved.
 */
import { spawnSync } from "node:child_process"
import { heldAdmission } from "./lib/check-slots.mjs"
import { insideSlot, MAKERS, matchesAny } from "./lib/gate-rules.mjs"
import { ALL_GENERATORS } from "./lib/generators.mjs"

const say = (text) => console.log(`run-generators: ${text}`)
function fail(code, message) {
  console.error(`run-generators: ${message}`)
  process.exit(code)
}

const argv = process.argv.slice(2)
if (argv.length > 1 || argv[0]?.startsWith("-")) fail(2, `usage: ${ALL_GENERATORS.join(" ")} [<base>]`)
const base = argv[0] ?? "main"

function git(...args) {
  const { status, stdout, stderr } = spawnSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 })
  if (status !== 0) fail(2, `git ${args[0]} failed: ${(stderr ?? "").trim()}`)
  return stdout
}
/** Ends as the command did, also when a signal ended it. */
function run([program, ...args]) {
  const { status, signal, error } = spawnSync(program, args, { stdio: "inherit" })
  if (error !== undefined) fail(127, `cannot start "${program}": ${error.message}`)
  if (signal !== null) say(`${signal} ended ${[program, ...args].join(" ")}`)
  return status ?? 1
}

process.chdir(git("rev-parse", "--show-toplevel").trimEnd())
const from = git("merge-base", base, "HEAD").trimEnd()
const names = (...args) => git(...args, "-z").split("\0").filter(Boolean)
const changed = () => [...names("diff", "--name-only", "--no-renames", from), ...names("ls-files", "--others", "--exclude-standard")]
const asksFor = ({ reads, writes }, paths) => paths.some((file) => matchesAny([...reads, ...writes.map(([pattern]) => pattern)], file))

const first = changed()
if (!MAKERS.some((maker) => asksFor(maker, first))) {
  say(`no generator is asked for by the ${first.length} files changed since ${from.slice(0, 9)}, so no place in the queue is taken`)
  process.exit(0)
}
// Without a place yet: the queue starts this script again, and knows it for a generator by its words.
if (heldAdmission() === null) process.exit(run([process.execPath, "scripts/heavy.mjs", "--kind", "suite", "--", ...ALL_GENERATORS, ...argv]))

const ran = []
for (const maker of MAKERS) {
  if (!asksFor(maker, changed())) continue
  const command = insideSlot(maker.run)
  const words = command.join(" ")
  say(`RUNS ${words}`)
  const startedAt = Date.now()
  const code = run(command)
  const seconds = Math.round((Date.now() - startedAt) / 1000)
  if (code !== 0) fail(code, `RED: ${words} ended with exit code ${code} after ${seconds} s; the generators behind it did not run`)
  ran.push(`${words} (${seconds} s)`)
}
say(`green: ${ran.join(", ")}`)
