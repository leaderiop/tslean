// check-dod-table (merge-gate 17, T-M0-16): the DoD merge-gate table and the
// executed `pnpm check` chain must agree in both directions.
//
// Direction A — every merge-gate row names something the chain executes: its
// command references a check-step module (runner-discovered), or a script
// that exists and is named by `scripts/run-check.mjs`, a step module, or the
// `spec/scripts` directory.
//
// Direction B — every check-step module (`scripts/check-steps/NN-*.mjs`) is
// named by at least one merge-gate row: an executed step without a DoD row is
// a described-but-unexecuted gate in reverse.
//
// The Planned-gates table is also parsed: reserved numbers must be unique and
// must not collide with live merge-gate numbers (the re-pointing discipline
// from T-M0-16).

import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

const DOD_PATH = "spec/process/definitions-of-done.md"
const RUN_CHECK_PATH = "scripts/run-check.mjs"
const STEPS_DIR = "scripts/check-steps"
const SPEC_SCRIPTS_DIR = "spec/scripts"

const GENERIC_TOKENS = new Set([
  "node", "pnpm", "npm", "cli", "check", "spec", "scripts", "packages",
  "package", "lake", "build", "run", "test", "tests", "json", "mjs", "ts",
  "with", "proof", "src", "dist", "config",
])

function parseMergeGateRows(text) {
  const section = text.slice(text.indexOf("## Merge gate"))
    .slice(0, Math.max(0, text.slice(text.indexOf("## Merge gate")).indexOf("\n## ")))
  const rows = []
  for (const line of section.split("\n")) {
    const match = /^\| (\d+) \| (.*?) \|/.exec(line)
    if (match !== null) rows.push({ number: Number(match[1]), command: match[2], line })
  }
  return rows
}

function parsePlannedReservedNumbers(text) {
  const start = text.indexOf("## Planned gates")
  const section = start === -1 ? "" : text.slice(start)
  const numbers = []
  for (const line of section.split("\n")) {
    const match = /^\| (\d+) \|/.exec(line)
    if (match !== null) numbers.push(Number(match[1]))
  }
  return numbers
}

function commandTokens(command) {
  return (command.match(/[A-Za-z0-9_@./-]{4,}/g) ?? []).filter(
    (token) => !GENERIC_TOKENS.has(token.toLowerCase()) && !/^\d+$/.test(token),
  )
}

export function run() {
  const dodText = readFileSync(DOD_PATH, "utf8")
  const rows = parseMergeGateRows(dodText)
  const failures = []

  const stepFiles = readdirSync(STEPS_DIR).filter((f) => f.endsWith(".mjs")).sort()
  let executedSurface = readFileSync(RUN_CHECK_PATH, "utf8")
  for (const step of stepFiles) {
    executedSurface += readFileSync(path.join(STEPS_DIR, step), "utf8")
  }
  for (const spec of readdirSync(SPEC_SCRIPTS_DIR)) {
    const full = path.join(SPEC_SCRIPTS_DIR, spec)
    if (spec.endsWith(".mjs") || spec.endsWith(".ts")) executedSurface += readFileSync(full, "utf8")
  }

  // Direction A: table → executed chain. A row that names an existing
  // check-step module is executed by the runner's discovery; anything else
  // must be traceable in the executed surface.
  for (const row of rows) {
    const stepNamed = [...row.command.matchAll(/check-steps\/([0-9A-Za-z-]+\.mjs)/g)].map((m) => m[1])
    for (const step of stepNamed) {
      try {
        readFileSync(path.join(STEPS_DIR, step), "utf8")
      } catch {
        failures.push(`DoD ${row.number} names step module ${step}, which does not exist`)
      }
    }
    if (stepNamed.length > 0) continue
    const tokens = commandTokens(row.command)
    const executed = tokens.some((token) => executedSurface.includes(token))
    if (!executed) {
      failures.push(
        `DoD ${row.number} command "${row.command}" is not executed by the chain ` +
          "(run-check.mjs, a check-step module, or spec/scripts)",
      )
    }
  }

  // Direction B: step module → table.
  const tableText = rows.map((row) => row.line).join("\n")
  for (const step of stepFiles) {
    if (!tableText.includes(step)) {
      failures.push(`check-step ${step} has no DoD merge-gate row`)
    }
  }

  // Planned-gates reservations: unique, never colliding with live rows.
  const liveNumbers = rows.map((row) => row.number)
  const reserved = parsePlannedReservedNumbers(dodText)
  const duplicates = reserved.filter((n, i) => reserved.indexOf(n) !== i)
  if (duplicates.length > 0) {
    failures.push(`planned-gates reserved numbers duplicated: ${duplicates.join(", ")}`)
  }
  const collisions = reserved.filter((n) => liveNumbers.includes(n))
  if (collisions.length > 0) {
    failures.push(
      `planned-gates reserved numbers collide with live merge-gate rows: ${collisions.join(", ")}`,
    )
  }

  if (failures.length > 0) {
    console.error("check-dod-table: the DoD merge-gate table and the executed chain disagree")
    for (const failure of failures) console.error(`check-dod-table: ${failure}`)
    return 1
  }
  console.log(
    `check-dod-table: ${rows.length} merge-gate rows and ${stepFiles.length} check-step modules agree; planned reservations ${reserved.length}`,
  )
  return 0
}

// Direct invocation for standalone verification (`node spec/scripts/
// check-dod-table.mjs`); the check runner imports { title, run } instead.
import { pathToFileURL } from "node:url"
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = run()
}
