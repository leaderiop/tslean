// check-dod-table (merge-gate 17, T-M0-16): the DoD merge-gate table and the
// executed `pnpm check` chain must agree in both directions.
//
// Direction A — every merge-gate row names something the chain executes: its
// command references a check-step module (runner-discovered), or a command
// token (4 or more characters, not a generic word) that is on the EXECUTED
// SURFACE. The surface counts what a step runs, not what its comments say
// (T-TRK-31, CCR-EL-219):
//   - for `scripts/run-check.mjs`, every `scripts/check-steps/*.mjs`, every
//     `spec/scripts/*.{mjs,ts}` and every file in the transitive closure of the
//     relative import specifiers of `run-check.mjs` and the check steps (static
//     `import ... from`, `export ... from`, `import "x"` and `import("x")` with a
//     literal specifier; a specifier is relative when it starts with `.`, bare
//     and `node:` specifiers are not followed, a specifier that resolves to no
//     file under the root is ignored, and the closure is cycle-safe), the surface
//     holds (a) the text of the file with its comments removed, string, template
//     and regular-expression literals kept (a real lexer, `lex` of
//     scripts/check-builtin-ids.mjs, never a regex), and (b) the
//     repository-relative path of the file;
//   - `spec/scripts` files are scanned whole (their own imports are not followed).
// A comment that cites a command therefore satisfies nothing; an import edge, a
// string literal that holds the command, or the path of an imported file does.
//
// Direction B — every check-step module (`scripts/check-steps/NN-*.mjs`) is
// named by at least one merge-gate row: an executed step without a DoD row is
// a described-but-unexecuted gate in reverse.
//
// The Planned-gates table is also parsed: reserved numbers must be unique and
// must not collide with live merge-gate numbers (the re-pointing discipline
// from T-M0-16).

import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"
import { CODE_FILE, relativeSpecifiers, stripComments } from "./lib/executed-surface.mjs"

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

const isFile = (full) => {
  try {
    return statSync(full).isFile()
  } catch {
    return false
  }
}

/** The file a relative specifier of `fromFile` (absolute) resolves to, or `undefined`. */
function resolveSpecifier(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier)
  const candidates = [base, `${base}.mjs`, `${base}.js`, `${base}.ts`, path.join(base, "index.mjs")]
  if (/\.m?js$/.test(base)) candidates.push(base.replace(/\.m?js$/, ".ts"))
  return candidates.find(isFile)
}

export function checkDodTable({ root = process.cwd() } = {}) {
  const absoluteRoot = path.resolve(root)
  const at = (relative) => path.join(absoluteRoot, relative)
  const dodText = readFileSync(at(DOD_PATH), "utf8")
  const rows = parseMergeGateRows(dodText)
  const failures = []

  const stepFiles = readdirSync(at(STEPS_DIR)).filter((f) => f.endsWith(".mjs")).sort()
  // The executed surface: comment-free code and the path of every file the chain reaches.
  const relativeOf = (full) => path.relative(absoluteRoot, full).split(path.sep).join("/")
  const inside = (full) => {
    const relative = path.relative(absoluteRoot, full)
    return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
  }
  const texts = new Map() // absolute path -> source text, for every source file on the surface
  const reached = new Set() // absolute paths of run-check.mjs, the steps and everything they import, transitively
  const queue = []
  const reach = (full, isReached) => {
    if (CODE_FILE.test(full) && !texts.has(full)) texts.set(full, readFileSync(full, "utf8"))
    if (isReached && !reached.has(full)) {
      reached.add(full)
      if (CODE_FILE.test(full)) queue.push(full)
    }
  }
  reach(at(RUN_CHECK_PATH), true)
  for (const step of stepFiles) reach(at(path.join(STEPS_DIR, step)), true)
  // spec/scripts files are scanned whole, as before; their own imports are not followed
  for (const spec of readdirSync(at(SPEC_SCRIPTS_DIR)).sort()) {
    if (spec.endsWith(".mjs") || spec.endsWith(".ts")) reach(at(path.join(SPEC_SCRIPTS_DIR, spec)), false)
  }
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const specifier of relativeSpecifiers(texts.get(next))) {
      const resolved = resolveSpecifier(next, specifier)
      if (resolved !== undefined && inside(resolved)) reach(resolved, true)
    }
  }
  const executedSurface = [
    ...[...reached].map(relativeOf),
    ...[...texts.values()].map(stripComments),
  ].join("\n")

  // Direction A: table → executed chain. A row that names an existing
  // check-step module is executed by the runner's discovery; anything else
  // must be traceable in the executed surface.
  for (const row of rows) {
    const stepNamed = [...row.command.matchAll(/check-steps\/([0-9A-Za-z-]+\.mjs)/g)].map((m) => m[1])
    for (const step of stepNamed) {
      try {
        readFileSync(at(path.join(STEPS_DIR, step)), "utf8")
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

  return { failures, rows: rows.length, steps: stepFiles.length, reserved: reserved.length }
}

export function run() {
  const { failures, rows, steps, reserved } = checkDodTable({ root: process.cwd() })
  if (failures.length > 0) {
    console.error("check-dod-table: the DoD merge-gate table and the executed chain disagree")
    for (const failure of failures) console.error(`check-dod-table: ${failure}`)
    return 1
  }
  console.log(
    `check-dod-table: ${rows} merge-gate rows and ${steps} check-step modules agree; planned reservations ${reserved}`,
  )
  return 0
}

// Direct invocation for standalone verification (`node spec/scripts/
// check-dod-table.mjs`); the check runner imports { title, run } instead.
import { pathToFileURL } from "node:url"
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = run()
}
