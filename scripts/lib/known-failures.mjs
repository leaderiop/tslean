/**
 * Strict known-failures ratchet over a vitest JSON report (T-TRK-02).
 *
 * `tests/known-failures.json` lists tests that fail for a reason outside this
 * repository's control, each with `{ id, reason, owner, retiredBy }`. The check
 * is strict in BOTH directions so that the list can only shrink:
 *
 * - a failing test that is not listed                  -> violation (unexpected)
 * - a listed test that is not failing (passed/skipped) -> violation (remove it from the list)
 * - a listed test that is absent from the run          -> violation (renamed or deleted)
 * - a file-level failure (import error, no test ran)   -> violation, never listable
 * - a suite/file-level hook or collection error, or an unhandled error (recorded by
 *   scripts/lib/vitest-error-reporter.mjs; the JSON report drops them) -> violation, never listable
 * - a malformed or duplicated list entry                -> violation
 * - a listed test that still fails                      -> reported as KNOWN-FAILURE, not a violation
 *
 * The id is the FULL test id: `<repo-relative file> > <ancestor titles> > <title>`.
 * A bare name would let a different test of the same name hide behind an entry.
 */
import { readFileSync } from "node:fs"
import path from "node:path"

export function testId(root, file, assertion) {
  const rel = path.isAbsolute(file) ? path.relative(root, file) : file
  return [rel.split(path.sep).join("/"), ...(assertion.ancestorTitles ?? []), assertion.title].join(" > ")
}

export function loadKnownFailures(file) {
  return JSON.parse(readFileSync(file, "utf8"))
}

/** Validate the list itself. Returns an array of messages (empty = valid). */
export function validateList(list) {
  if (!Array.isArray(list)) return ["known-failures list must be a JSON array"]
  const problems = []
  const seen = new Set()
  list.forEach((entry, index) => {
    const where = `known-failures[${index}]`
    if (entry === null || typeof entry !== "object") return void problems.push(`${where}: not an object`)
    for (const key of ["id", "reason", "owner", "retiredBy"]) {
      if (typeof entry[key] !== "string" || entry[key].trim() === "") problems.push(`${where}: "${key}" must be a non-empty string`)
    }
    const extra = Object.keys(entry).filter((key) => !["id", "reason", "owner", "retiredBy"].includes(key))
    if (extra.length > 0) problems.push(`${where}: unknown key(s) ${extra.join(", ")}`)
    if (typeof entry.id === "string") {
      if (seen.has(entry.id)) problems.push(`${where}: duplicate id ${entry.id}`)
      seen.add(entry.id)
    }
  })
  return problems
}

/**
 * Compare a vitest JSON report (already parsed) with the list.
 * `hookErrors` is the `errors` array written by the error reporter ({ where, message }[]).
 * Returns { unexpected, passing, missing, fileFailures, hookErrors, malformed, known, ok }.
 */
export function evaluateRatchet(report, list, root = process.cwd(), hookErrors = []) {
  const malformed = validateList(list)
  const listed = new Map(Array.isArray(list) ? list.filter((e) => e && typeof e.id === "string").map((e) => [e.id, e]) : [])
  const status = new Map() // id -> array of statuses (a test.each title may repeat)
  const unexpected = []
  const fileFailures = []
  for (const result of report.testResults ?? []) {
    const assertions = result.assertionResults ?? []
    const rel = path.relative(root, result.name).split(path.sep).join("/")
    if (result.status === "failed" && !assertions.some((a) => a.status === "failed")) {
      fileFailures.push({ file: rel, message: String(result.message ?? "").slice(0, 2000) })
    }
    for (const assertion of assertions) {
      const id = testId(root, result.name, assertion)
      if (!status.has(id)) status.set(id, [])
      status.get(id).push(assertion.status)
      if (assertion.status === "failed" && !listed.has(id)) {
        unexpected.push({ id, message: (assertion.failureMessages ?? []).join("\n").slice(0, 2000) })
      }
    }
  }
  const known = []
  const passing = []
  const missing = []
  for (const [id, entry] of listed) {
    const seen = status.get(id)
    if (seen === undefined) missing.push(entry)
    else if (seen.every((s) => s === "failed")) known.push(entry)
    else passing.push({ entry, statuses: seen })
  }
  const ok = unexpected.length === 0 && passing.length === 0 && missing.length === 0 && fileFailures.length === 0 && hookErrors.length === 0 && malformed.length === 0
  return { ok, unexpected, passing, missing, fileFailures, hookErrors, malformed, known }
}

/** Human-readable lines for a result: KNOWN-FAILURE lines first, then every violation. */
export function formatRatchet(result, listPath = "tests/known-failures.json") {
  const lines = []
  for (const entry of result.known) lines.push(`KNOWN-FAILURE ${entry.id}  (owner: ${entry.owner}; retiredBy: ${entry.retiredBy}; reason: ${entry.reason})`)
  for (const problem of result.malformed) lines.push(`ratchet: invalid ${listPath}: ${problem}`)
  for (const failure of result.unexpected) lines.push(`ratchet: UNEXPECTED FAILURE ${failure.id}\n${indent(failure.message)}`)
  for (const failure of result.fileFailures) lines.push(`ratchet: FILE-LEVEL FAILURE ${failure.file}\n${indent(failure.message)}`)
  for (const error of result.hookErrors) lines.push(`ratchet: HOOK/MODULE ERROR in ${error.where}\n${indent(error.message)}`)
  for (const { entry, statuses } of result.passing) {
    lines.push(`ratchet: ${entry.id} is listed as a known failure but now ${statuses.join("/")}: remove it from ${listPath}`)
  }
  for (const entry of result.missing) {
    lines.push(`ratchet: ${entry.id} is listed as a known failure but did not run (renamed or deleted?): fix or remove it in ${listPath}`)
  }
  return lines
}

const indent = (text) => text.split("\n").map((line) => `    ${line}`).join("\n")

/**
 * Read the error reporter's file. Returns { errors } or { problem } (missing, unreadable or malformed:
 * the ratchet then fails closed, because it cannot know that no hook error was thrown).
 */
export function readHookErrors(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"))
    if (!Array.isArray(parsed?.errors)) return { problem: `${file} has no "errors" array` }
    return { errors: parsed.errors.map((e) => ({ where: String(e?.where ?? "?"), message: String(e?.message ?? "") })) }
  } catch (error) {
    return { problem: `no readable error record at ${file} (${error instanceof Error ? error.message : String(error)}): the vitest error reporter did not run` }
  }
}

/** The vitest command line the ratchet needs: default + JSON reporters and the error reporter. */
export function ratchetVitestArgs(reportPath, extraArgs = []) {
  return ["vitest", "run", "--reporter=default", "--reporter=json", `--outputFile.json=${reportPath}`, "--reporter=./scripts/lib/vitest-error-reporter.mjs", "--reporter=./scripts/lib/live-reporter.mjs", ...extraArgs]
}
