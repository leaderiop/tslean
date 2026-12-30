#!/usr/bin/env node
// The mutation ledger (T-P2-96, D-15 decisions 2 to 6): merge-by-key of Stryker reports, the same-commit seeded re-run
// primitive, the attestation verifier, and the store on the orphan branch `mutation-ledger`.
//
//   node scripts/mutation-ledger.mjs verify  <evidence.json> [--commit <sha>] [--root <dir>]
//   node scripts/mutation-ledger.mjs publish <evidence.json> [--root <dir>]
//   node scripts/mutation-ledger.mjs latest  [--root <dir>]
//   node scripts/mutation-ledger.mjs attest  <evidence.json> [--root <dir>]     reconfirmTimeouts, then publish
//
// Evidence (`tsl-mutation-evidence/1`) is what an attestation of one package at one commit C is made from:
//
//   { format, package, commit, profile: "audit" | "iterate", versions: { stryker, node }, inputHash, concurrency, sampledLoad,
//     enumeration,                    the T-P2-94 plan at C (scripts/mutation-enumerate.mjs --json)
//     equivalents?,                   mutant keys the producer claims equivalent: each must apply in the committed register
//     scope?,                         { name, files }: a scoped attestation's package scope (D-16, below)
//     runs: [ { id, kind: "cold" | "seeded", scope: "full" | ["<file>" | "<file>:<l1>-<l2>", …], dryRun: "green",
//               phase?: "A" | "B" | "C" | "reconfirm",   the audit phase (T-P2-100); unset = Phase A (or the
//                                     re-confirmation run), and only a run recorded as Phase A may set ignoreStatic
//               report,               the run's full mutation-testing-report-schema report (Stryker's `json` reporter)
//               seedFrom?, targets?, executed? } ] },       seeded runs only, see seededRerun
//     reconfirmation? }               the timeout re-confirmation stage's record (T-P2-98, see reconfirmTimeouts)
//
// Timeouts (D-15 decision 9, T-P2-98): before an attestation is published, reconfirmTimeouts re-runs R = every
// time-based Timeout plus every mutant killed only by known-flaky tests (FLAKY_TESTS) through the seeded primitive, at
// full scope, with timeoutFactor x2, once the 1-minute load is at most LOAD_LIMIT. The re-run is the evidence's last
// run; verify refuses evidence with an R that no such run re-ran (clause `timeouts`) and judges each mutant of R from
// the re-run's own report: a repeat timeout or a kill by a non-flaky test is detected, anything else undetected.
//
// The audit profile (D-15 decision 8, T-P2-100; PROFILES in stryker.config.gate.mjs): auditRuns makes Phase A (the
// iterate run, a cold full-scope run), then, when Phase A set `ignoreStatic`, Phase B (exactly its only-static mutants)
// and Phase C (every hybrid mutant it reported Killed or Timeout), each one seeded re-run at full scope with
// `ignoreStatic` off, all at one commit and merged by key. verify accepts only the audit profile, and a run that set
// `ignoreStatic` only as an audit's recorded Phase A whose Phases B and C are present and target exactly those sets
// (auditTargets). The manifest records the phase of every result (resultPhases).
//
// The runs merge in order, by mutant key (mergeReports); a later run's result replaces an earlier one. A run whose
// scope is a recorded shard contributes only the mutants that scope includes (the rest are dropped before the merge):
// a narrowed incremental run carries stale out-of-scope results over at current, diff-shifted locations
// (incremental-differ.js:130-155), which no byte-equality check can see.
//
// Package scope (D-16, T-P2-154): a front attestation is a front-core attestation. Its evidence records
// `scope: { name: "front-core", files }`, `files` equal to SCOPE_PATH#front-core at C (`git show C:.plan/mutation-scope.json`),
// every run's real `mutate` is that list (the worker sets it from SCOPE_ENV), and the merged key set must equal the
// enumeration at C restricted to those files (the other files' mutants are dropped). A front evidence with no scope, a
// scope differing from the committed list, or the advisory front-rest scope is refused; tsir and translate are
// attested whole and record no scope. The manifest records the scope, and readAttestation checks it against the
// evidence.
//
// verify(evidence, C) refuses unless every D-15 clause holds (see VERIFY_CLAUSES); it never trusts a field the report
// itself can contradict: a run's real mutate scope, incrementality, `ignoreStatic` and Stryker version are read from
// the report's own `config` and `framework`. publish() writes an accepted (green or red) attestation as one commit on
// `mutation-ledger` with git plumbing (a private index, `commit-tree`, a compare-and-swap `update-ref`): never `main`,
// never the working tree, never the index. `.reports/tsl/mutation/` (gitignored) is a regenerable local cache, never
// the authority. Files under `.reports/tmp/` are never evidence.
//
// Size (T-P4-25): a whole report is never one JS string. V8 caps a string at MAX_STRING (2^29 - 24 chars), and a
// merged report spells every test as its test key in every mutant's coveredBy (translate: 15k mutants x 2.5k tests),
// so `JSON.stringify` of it throws "Invalid string length". Reports are written in chunks (emitJson, byte-identical to
// JSON.stringify and canonicalJson), read with parseJson (JSON.parse below the cap, a chunk-free parser above it), and
// the seed handed to Stryker spells its tests with short ids (compactTestIds): Stryker reads that file with one
// JSON.parse.
import "./lib/handed-over.mjs"
import { execFileSync, spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync, writeSync } from "node:fs"
import { constants as bufferConstants } from "node:buffer"
import { loadavg, tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { gunzipSync, gzipSync } from "node:zlib"
import { BREAK, HIT_LIMIT_REASON, RECONFIRM_PHASE, STATIC_REASON, formatScore, fullDenominatorScore, fullMutateScope } from "../stryker.config.gate.mjs"
import { FORMAT as PLAN_FORMAT, canonicalJson, mutantKey } from "./mutation-enumerate.mjs"
import { REGISTER_PATH, applicableEntries, entryKey, validateRegister } from "./mutation-equivalents.mjs"

/** The format tags of evidence and of a ledger manifest. */
export const EVIDENCE_FORMAT = "tsl-mutation-evidence/1"
export const MANIFEST_FORMAT = "tsl-mutation-attestation/1"

/** The orphan branch that holds attestations, and the local cache (gitignored, never the authority). */
export const LEDGER_BRANCH = "mutation-ledger"
export const LEDGER_REF = `refs/heads/${LEDGER_BRANCH}`
export const CACHE_DIR = ".reports/tsl/mutation"

/** The reporter plugin the seeded primitive's worker adds to Stryker. */
export const REPORTER = "tsl-mutation-ledger"

/** The clauses of verify, in the order it checks them; each failure starts with `<clause>: `. */
export const VERIFY_CLAUSES = ["format", "source", "scope", "kind", "dry-run", "superset", "timeouts", "enumeration", "profile", "versions", "input-hash", "equivalents"]

/** The directory of an attestation on the ledger branch and in the cache. */
export const attestationDir = (pkg, commit, inputHash) => `attestations/${pkg}/${commit}/${inputHash}`

const sha256 = (data) => createHash("sha256").update(data).digest("hex")
const sorted = (values) => [...values].sort()
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value)

// ---------------------------------------------------------------------------------------------------------------
// Merge by key (pure).

/**
 * The identifying key of a test, as Stryker's incremental differ spells it (`<file>@<line>:<column>\n<name>`, with the
 * report's 1-based start position, or 0:0 when the runner reports none). Test ids are unique only inside one report.
 */
export function testKey(file, test) {
  const start = test.location?.start ?? { line: 0, column: 0 }
  return `${file}@${start.line}:${start.column}\n${test.name}`
}

/**
 * A report's mutants and tests with report-independent identities: `mutants` maps each mutant key (mutantKey) to
 * `{ file, mutant }` where the mutant's `killedBy` and `coveredBy` hold test keys; `tests` maps each test key to
 * `{ file, test }`. A key listed twice is an error (D-15 merges evidence by key).
 */
export function normalizeReport(report) {
  const tests = new Map()
  const idToKey = new Map()
  for (const [file, slot] of Object.entries(report?.testFiles ?? {})) {
    for (const test of slot?.tests ?? []) {
      const key = testKey(file, test)
      idToKey.set(test.id, key)
      tests.set(key, { file, test: { ...test, id: key } })
    }
  }
  const toKeys = (ids) => (ids === undefined ? undefined : sorted(ids.map((id) => idToKey.get(id) ?? `unknown test id ${id}`)))
  const mutants = new Map()
  for (const [file, slot] of Object.entries(report?.files ?? {})) {
    for (const mutant of slot?.mutants ?? []) {
      const key = mutantKey(file, mutant)
      if (mutants.has(key)) throw new Error(`the report lists mutant ${key} twice`)
      const copy = { ...mutant, id: key }
      if (mutant.killedBy !== undefined) copy.killedBy = toKeys(mutant.killedBy)
      if (mutant.coveredBy !== undefined) copy.coveredBy = toKeys(mutant.coveredBy)
      mutants.set(key, { file, mutant: copy })
    }
  }
  return { mutants, tests }
}

/**
 * The part of a mutant result that a reused (seeded) result copies from its seed: status, statusReason,
 * testsCompleted and killedBy (as test keys). Two results with equal fingerprints are byte-identical results.
 */
export function resultFingerprint(mutant) {
  return canonicalJson({ killedBy: mutant.killedBy ?? [], status: mutant.status, statusReason: mutant.statusReason ?? null, testsCompleted: mutant.testsCompleted ?? null })
}

/** What the report of Stryker says of a mutant and of a test, as far as it is read here.
 * @typedef {{ id: string, mutatorName: string, replacement: string, status: string, statusReason?: string, testsCompleted?: number, killedBy?: string[], coveredBy?: string[], static?: boolean, location: { start: { line: number, column: number }, end: { line: number, column: number } } }} ReportMutant */
/** @typedef {{ id: string, name: string }} ReportTest */

/**
 * Merges normalized entries into one mutation-testing-report-schema report: each mutant once, by key, the last
 * entry winning; mutant ids are their keys and test ids their test keys (so the result is also a valid Stryker
 * incremental file). `sources` maps file to source text (the latest report's), `tests` is the union of test entries.
 * @returns {{ schemaVersion: string, thresholds: { high: number, low: number }, files: Record<string, { language: string, source: string, mutants: ReportMutant[] }>, testFiles: Record<string, { source?: string, tests: ReportTest[] }> }}
 */
function buildReport({ mutants, sources, tests, testSources, base }) {
  const files = {}
  for (const [file, source] of [...sources].sort(([a], [b]) => (a < b ? -1 : 1))) files[file] = { language: "typescript", source, mutants: [] }
  for (const key of sorted(mutants.keys())) {
    const { file, mutant } = mutants.get(key)
    ;(files[file] ??= { language: "typescript", source: sources.get(file) ?? "", mutants: [] }).mutants.push(mutant)
  }
  const testFiles = {}
  for (const [file, source] of [...testSources].sort(([a], [b]) => (a < b ? -1 : 1))) testFiles[file] = { source, tests: [] }
  for (const key of sorted(tests.keys())) {
    const { file, test } = tests.get(key)
    ;(testFiles[file] ??= { tests: [] }).tests.push(test)
  }
  return { schemaVersion: base?.schemaVersion ?? "2", thresholds: base?.thresholds ?? { high: 80, low: 60 }, files, testFiles }
}

/**
 * Merge-by-key of reports (D-15 decision 3): each item is a report, or `{ report, include }` where `include(file,
 * mutant)` keeps only the mutants a recorded shard scope includes. Later items win. The result is one report whose
 * mutant ids are mutant keys and whose test ids are test keys.
 */
export function mergeReports(items) {
  const mutants = new Map()
  const tests = new Map()
  const sources = new Map()
  const testSources = new Map()
  let base
  for (const item of items) {
    const { report, include } = item?.report !== undefined && item?.files === undefined ? item : { report: item, include: undefined }
    base = report
    const normal = normalizeReport(report)
    for (const [file, slot] of Object.entries(report.files ?? {})) if (slot.source !== undefined) sources.set(file, slot.source)
    for (const [file, slot] of Object.entries(report.testFiles ?? {})) if (slot.source !== undefined) testSources.set(file, slot.source)
    for (const [key, entry] of normal.tests) tests.set(key, entry)
    for (const [key, entry] of normal.mutants) if (include === undefined || include(entry.file, entry.mutant)) mutants.set(key, entry)
  }
  return buildReport({ mutants, sources, tests, testSources, base })
}

/** A report without the mutants whose keys are in `targets`: the seed of a seeded re-run of R = `targets`. */
export function withoutTargets(report, targets) {
  const drop = new Set(targets)
  return mergeReports([{ report, include: (file, mutant) => !drop.has(mutant.id) }])
}

/** The mutant keys of a report. */
export const reportKeys = (report) => [...normalizeReport(report).mutants.keys()]

/**
 * The seed file's report: `report` with every test id replaced by a short one (base 36, in testFiles order) in its
 * tests and in every mutant's killedBy and coveredBy (T-P4-25). Equal ids stay equal and different ids different, and
 * an id no test carries is kept as it is (no short id equals one), so normalizeReport of the result is normalizeReport
 * of `report`. Stryker's incremental differ never compares a seed's test ids with the new run's: it re-keys each old
 * test by `<file>@<line>:<column>\n<name>` (incremental-differ.js collectReusableTestInfo, testToIdentifyingKey) and
 * maps killedBy and coveredBy through its own id table. So the seeded run is the same, and the seed's coverage costs a
 * few characters per entry instead of a whole test key.
 */
export function compactTestIds(report) {
  const known = new Set()
  for (const slot of Object.values(report?.testFiles ?? {})) for (const test of slot?.tests ?? []) known.add(test.id)
  const foreign = new Set()
  for (const slot of Object.values(report?.files ?? {})) {
    for (const mutant of slot?.mutants ?? []) {
      for (const id of mutant.killedBy ?? []) if (!known.has(id)) foreign.add(id)
      for (const id of mutant.coveredBy ?? []) if (!known.has(id)) foreign.add(id)
    }
  }
  const short = new Map()
  let next = 0
  const shortOf = (id) => {
    let value = short.get(id)
    if (value === undefined) {
      do value = (next++).toString(36)
      while (foreign.has(value))
      short.set(id, value)
    }
    return value
  }
  const map = (ids) => (ids === undefined ? undefined : ids.map((id) => (known.has(id) ? shortOf(id) : id)))
  const result = { ...report }
  if (report.testFiles !== undefined) {
    result.testFiles = {}
    for (const [file, slot] of Object.entries(report.testFiles)) result.testFiles[file] = slot?.tests === undefined ? slot : { ...slot, tests: slot.tests.map((test) => ({ ...test, id: shortOf(test.id) })) }
  }
  result.files = {}
  for (const [file, slot] of Object.entries(report.files ?? {})) {
    result.files[file] = {
      ...slot,
      mutants: (slot?.mutants ?? []).map((mutant) => {
        const copy = { ...mutant }
        if (mutant.killedBy !== undefined) copy.killedBy = map(mutant.killedBy)
        if (mutant.coveredBy !== undefined) copy.coveredBy = map(mutant.coveredBy)
        return copy
      }),
    }
  }
  return result
}

// ---------------------------------------------------------------------------------------------------------------
// JSON without one whole string (T-P4-25).

/** The longest string V8 makes (2^29 - 24 chars on 64-bit): no JSON text of a whole report may need one. */
export const MAX_STRING = bufferConstants.MAX_STRING_LENGTH

const CHUNK = 1 << 20
const isArrayIndex = (key) => /^(?:0|[1-9]\d*)$/.test(key) && Number(key) < 4294967295

/**
 * The key order of canonicalJson's objects: sorted, except that V8 lists array-index keys first, in numeric order, in
 * the object canonicalJson rebuilds (Object.fromEntries), so JSON.stringify writes them first.
 */
function canonicalKeys(object) {
  const keys = Object.keys(object).sort()
  if (!keys.some(isArrayIndex)) return keys
  return [...keys.filter(isArrayIndex).sort((a, b) => Number(a) - Number(b)), ...keys.filter((key) => !isArrayIndex(key))]
}

const omitted = (value) => value === undefined || typeof value === "function" || typeof value === "symbol"

/**
 * Emits the JSON text of `value` to `emit` in chunks of about a million characters, never the whole text as one
 * string: byte-identical to `JSON.stringify(value)`, or with `canonical` to canonicalJson(value) (scripts/
 * mutation-enumerate.mjs: keys sorted, two-space indent, a final newline), for JSON data (objects, arrays, strings,
 * finite numbers, booleans, null; undefined, functions and symbols are dropped from objects and null in arrays, as
 * JSON.stringify does). Returns the number of characters emitted.
 */
export function emitJson(value, emit, { canonical = false } = {}) {
  let pending = ""
  let total = 0
  const out = (text) => {
    pending += text
    if (pending.length >= CHUNK) {
      total += pending.length
      emit(pending)
      pending = ""
    }
  }
  const keysOf = canonical ? canonicalKeys : Object.keys
  const write = (item, key, depth) => {
    if (!canonical && item !== null && typeof item === "object" && typeof item.toJSON === "function") item = item.toJSON(key)
    if (item === null || typeof item !== "object") {
      out(JSON.stringify(item) ?? "null")
      return
    }
    const inner = canonical ? `\n${"  ".repeat(depth + 1)}` : ""
    const close = canonical ? `\n${"  ".repeat(depth)}` : ""
    if (Array.isArray(item)) {
      if (item.length === 0) return out("[]")
      out("[")
      for (let index = 0; index < item.length; index++) {
        out(index === 0 ? inner : `,${inner}`)
        // undefined, a function or a symbol has no JSON text: write spells it null, as JSON.stringify does in arrays.
        write(item[index], String(index), depth + 1)
      }
      return out(`${close}]`)
    }
    out("{")
    let first = true
    for (const name of keysOf(item)) {
      const member = item[name]
      if (omitted(member)) continue
      out(`${first ? inner : `,${inner}`}${JSON.stringify(name)}${canonical ? ": " : ":"}`)
      first = false
      write(member, name, depth + 1)
    }
    out(first ? "}" : `${close}}`)
  }
  if (omitted(value)) throw new Error("emitJson: the value has no JSON text")
  write(value, "", 0)
  if (canonical) out("\n")
  if (pending !== "") {
    total += pending.length
    emit(pending)
  }
  return total
}

/** The UTF-8 bytes of `JSON.stringify(value)` (or canonicalJson(value) with `canonical`), as one Buffer. */
export function jsonBuffer(value, options) {
  const parts = []
  emitJson(value, (text) => parts.push(Buffer.from(text, "utf8")), options)
  return Buffer.concat(parts)
}

/**
 * Writes `JSON.stringify(value)` (or canonicalJson with `canonical`) to `file` in chunks, through a temporary file
 * renamed into place (a crash never leaves half a file; a failed write removes the temporary). Returns the number of
 * characters written.
 */
export function writeJsonFile(file, value, options) {
  const partial = `${file}.partial`
  const fd = openSync(partial, "w")
  let chars
  try {
    try {
      chars = emitJson(value, (text) => writeSync(fd, text), options)
    } finally {
      closeSync(fd)
    }
  } catch (error) {
    rmSync(partial, { force: true })
    throw error
  }
  renameSync(partial, file)
  return chars
}

/** Whether `bytes` is exactly the JSON text of `value` (as jsonBuffer would write it), compared chunk by chunk. */
export function sameJsonText(value, bytes, options) {
  const stop = Symbol("differs")
  let offset = 0
  try {
    emitJson(
      value,
      (text) => {
        const chunk = Buffer.from(text, "utf8")
        if (!chunk.equals(bytes.subarray(offset, offset + chunk.length))) throw stop
        offset += chunk.length
      },
      options,
    )
  } catch (error) {
    if (error === stop) return false
    throw error
  }
  return offset === bytes.length
}

/**
 * Parses the UTF-8 JSON text in `bytes` (a Buffer): with JSON.parse while the text fits in one string (at most `limit`
 * bytes, default MAX_STRING), else with parseLargeJson, which never makes the whole text one string.
 */
export function parseJson(bytes, { limit = MAX_STRING } = {}) {
  return bytes.length <= limit ? JSON.parse(bytes.toString("utf8")) : parseLargeJson(bytes)
}

/** parseJson of a file's content. */
export const readJsonFile = (file, options) => parseJson(readFileSync(file), options)

/** Strings up to this length are interned by parseLargeJson (test keys and ids; not source texts). */
const INTERN_LIMIT = 4096

const isNumberByte = (byte) => (byte >= 0x30 && byte <= 0x39) || byte === 0x2d || byte === 0x2b || byte === 0x2e || byte === 0x65 || byte === 0x45

/**
 * A JSON parser over a Buffer that builds the value JSON.parse would, making one string per string value (each
 * through JSON.parse when it holds an escape, so escapes are exact), never one of the whole text. Short strings are
 * interned: a report repeats its test ids in every coveredBy. Throws a SyntaxError on text that is not one JSON value.
 */
export function parseLargeJson(bytes) {
  const intern = new Map()
  let at = 0
  const fail = (what) => {
    throw new SyntaxError(`parseLargeJson: ${what} at byte ${at}`)
  }
  const space = () => {
    for (;;) {
      const byte = bytes[at]
      if (byte === 0x20 || byte === 0x0a || byte === 0x0d || byte === 0x09) at++
      else return
    }
  }
  const string = () => {
    const start = at
    let escaped = false
    at++
    for (;;) {
      if (at >= bytes.length) fail("an unterminated string")
      const byte = bytes[at]
      if (byte === 0x22) break
      if (byte < 0x20) fail("a control character in a string")
      if (byte === 0x5c) {
        escaped = true
        at++
      }
      at++
    }
    at++
    const text = escaped ? JSON.parse(bytes.toString("utf8", start, at)) : bytes.toString("utf8", start + 1, at - 1)
    if (text.length > INTERN_LIMIT) return text
    const known = intern.get(text)
    if (known !== undefined) return known
    intern.set(text, text)
    return text
  }
  const literal = (word, result) => {
    if (bytes.toString("latin1", at, at + word.length) !== word) fail("an unexpected token")
    at += word.length
    return result
  }
  const value = () => {
    space()
    const byte = bytes[at]
    if (byte === 0x22) return string()
    if (byte === 0x7b) {
      at++
      const object = {}
      space()
      if (bytes[at] === 0x7d) {
        at++
        return object
      }
      for (;;) {
        space()
        if (bytes[at] !== 0x22) fail("an object key that is not a string")
        const key = string()
        space()
        if (bytes[at] !== 0x3a) fail("a missing ':'")
        at++
        const member = value()
        if (key === "__proto__") Object.defineProperty(object, key, { value: member, enumerable: true, writable: true, configurable: true })
        else object[key] = member
        space()
        if (bytes[at] === 0x2c) at++
        else if (bytes[at] === 0x7d) {
          at++
          return object
        } else fail("a missing ',' or '}'")
      }
    }
    if (byte === 0x5b) {
      at++
      const array = []
      space()
      if (bytes[at] === 0x5d) {
        at++
        return array
      }
      for (;;) {
        array.push(value())
        space()
        if (bytes[at] === 0x2c) at++
        else if (bytes[at] === 0x5d) {
          at++
          return array
        } else fail("a missing ',' or ']'")
      }
    }
    if (byte === 0x74) return literal("true", true)
    if (byte === 0x66) return literal("false", false)
    if (byte === 0x6e) return literal("null", null)
    if (byte === 0x2d || (byte >= 0x30 && byte <= 0x39)) {
      const start = at
      while (at < bytes.length && isNumberByte(bytes[at])) at++
      return JSON.parse(bytes.toString("latin1", start, at))
    }
    return fail(at >= bytes.length ? "the end of the text" : "an unexpected token")
  }
  const result = value()
  space()
  if (at !== bytes.length) fail("text after the JSON value")
  return result
}

// ---------------------------------------------------------------------------------------------------------------
// Scope (pure).

const GLOB = /[*?[\]{}!]/

/**
 * Parses a recorded shard scope: each entry is an exact file (`<file>`) or a line range of one (`<file>:<l1>-<l2>`,
 * 1-based, inclusive, Stryker's mutate-range syntax without columns). A glob, a column range or a malformed range is
 * not an exact scope and is refused (D-15: exact `line:col` residual ranges are never used).
 */
export function parseScope(entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error("a shard scope is a non-empty array of <file> or <file>:<l1>-<l2>")
  return entries.map((entry) => {
    if (typeof entry !== "string" || entry === "") throw new Error(`shard scope entry ${JSON.stringify(entry)} is not a string`)
    if (GLOB.test(entry)) throw new Error(`shard scope entry "${entry}" is a glob or negation, not an exact scope`)
    const match = /^(.+?):(\d+)-(\d+)$/.exec(entry)
    if (match === null) {
      if (/:\d/.test(entry)) throw new Error(`shard scope entry "${entry}" is not <file> or <file>:<l1>-<l2>`)
      return { file: entry, start: 1, end: Number.POSITIVE_INFINITY }
    }
    const start = Number(match[2])
    const end = Number(match[3])
    if (start < 1 || end < start) throw new Error(`shard scope entry "${entry}" is not a range l1-l2 with 1 <= l1 <= l2`)
    return { file: match[1], start, end }
  })
}

/** Whether a parsed scope includes a mutant the way Stryker's `locationIncluded` does: its whole node inside a range. */
export function scopeIncludes(scope, file, mutant) {
  const { start, end } = mutant.location
  return scope.some((range) => range.file === file && start.line >= range.start && end.line <= range.end)
}

// ---------------------------------------------------------------------------------------------------------------
// Committed package scopes (D-16, T-P2-154).

/**
 * The committed scope file (D-16): `{ "front-core": [...], "front-rest": [...] }`, each list the exact, sorted,
 * repository-relative paths of `packages/front/src/**\/*.ts` files (declaration files excluded; no globs, so a list is
 * Stryker's `mutate` as it stands and a verifier's exact scope). Every such file is in exactly one list; a new file
 * goes to front-core (D-16 decision 2a), and moving one out of core needs a panel decision. It lives under `.plan/`,
 * which the input hash does not cover (isInputPath): a scope change alone never makes an attestation stale, so a front
 * attestation records the list it measured and the verifier and check-step 67 compare it with the committed one.
 */
export const SCOPE_PATH = ".plan/mutation-scope.json"

/** The named scopes of SCOPE_PATH and the package each one divides. */
export const SCOPES = Object.freeze({ "front-core": "front", "front-rest": "front" })

/**
 * The scope an attestation of a package must record (D-16 decision 2a): a front attestation is a front-core
 * attestation, over exactly the committed front-core list at its commit. A package not named here is attested whole
 * and records no scope. front-rest is advisory and never an attestation (D-16 decision 2c).
 */
export const ATTESTED_SCOPE = Object.freeze({ front: "front-core" })

/** The mutate scope of a scoped package: its source files, as SCOPE_PATH lists them. */
const scopeMember = (pkg) => new RegExp(String.raw`^packages/${pkg}/src/(?:[^/]+/)*[^/]+\.ts$`)

/**
 * Parses the text of SCOPE_PATH. Returns the scope object, or throws with what is wrong: not exactly the keys of
 * SCOPES, a list that is not an array of exact, sorted, unique package-source paths (no glob, no declaration file), or
 * a file in two lists.
 */
export function parseScopeFile(text) {
  let scopes
  try {
    scopes = JSON.parse(text)
  } catch (error) {
    throw new Error(`${SCOPE_PATH} does not parse (${error.message})`)
  }
  if (!isObject(scopes)) throw new Error(`${SCOPE_PATH} is not an object of named scopes`)
  const names = Object.keys(scopes).sort()
  if (!sameList(names, Object.keys(SCOPES).sort())) throw new Error(`${SCOPE_PATH} names the scopes ${JSON.stringify(names)}, not exactly ${JSON.stringify(Object.keys(SCOPES).sort())}`)
  const owner = new Map()
  for (const name of Object.keys(SCOPES)) {
    const files = scopes[name]
    const member = scopeMember(SCOPES[name])
    if (!Array.isArray(files)) throw new Error(`${SCOPE_PATH}#${name} is not an array of files`)
    for (const file of files) {
      if (typeof file !== "string" || GLOB.test(file) || file.endsWith(".d.ts") || !member.test(file)) throw new Error(`${SCOPE_PATH}#${name}: ${JSON.stringify(file)} is not an exact packages/${SCOPES[name]}/src/**/*.ts path (no glob, no .d.ts)`)
      if (owner.has(file)) throw new Error(`${SCOPE_PATH}: ${file} is listed ${owner.get(file) === name ? "twice in" : `in both ${owner.get(file)} and`} ${name}`)
      owner.set(file, name)
    }
    if (!sameList(files, sorted(files))) throw new Error(`${SCOPE_PATH}#${name} is not sorted`)
  }
  return scopes
}

/** The scopes of SCOPE_PATH at `commit` through `readSource` ((commit, file) => text | null); throws when absent or invalid. */
export function scopesAt(readSource, commit) {
  const text = readSource(commit, SCOPE_PATH)
  if (text === null) throw new Error(`${SCOPE_PATH} does not exist at ${commit}`)
  return parseScopeFile(text)
}

/**
 * The coverage failures of a scope object over the package source files `sources` (every tracked
 * `packages/<pkg>/src/**\/*.ts` of a scoped package, declaration files included or not): a source file in no list (a
 * new file goes to front-core, D-16), and a listed file that is no source file. Returns `[string]`, empty when every
 * source is in exactly one list (parseScopeFile already refuses a file in two).
 */
export function scopeCoverage(scopes, sources) {
  const failures = []
  const listed = new Map()
  for (const [name, files] of Object.entries(scopes)) for (const file of files) listed.set(file, name)
  const packages = new Set(Object.values(SCOPES))
  const wanted = sorted(sources.filter((file) => !file.endsWith(".d.ts") && [...packages].some((pkg) => scopeMember(pkg).test(file))))
  for (const file of wanted) if (!listed.has(file)) failures.push(`${file} is in no list of ${SCOPE_PATH}: add it to front-core (a new front source file is core by default, D-16)`)
  const known = new Set(wanted)
  for (const [file, name] of listed) if (!known.has(file)) failures.push(`${SCOPE_PATH}#${name} lists ${file}, which is not a tracked source file`)
  return failures
}

/** The `include` of a run for mergeReports: everything for a full-scope run, the recorded shard for a shard. */
function includeOf(run) {
  if (run.scope === "full") return undefined
  const scope = parseScope(run.scope)
  return (file, mutant) => scopeIncludes(scope, file, mutant)
}

// ---------------------------------------------------------------------------------------------------------------
// Input hash (git).

/**
 * The tracked paths that are NOT inputs of any package's mutation run: planning, documentation and CI files that no
 * package test, package source, or root script a package test runs reads (a test in tests/mutation-ledger.test.ts scans
 * them for references). Each entry is a top-level file, or a top-level directory written with a trailing slash.
 * Everything else tracked at C is an input (D-15 decision 2), and so is every source file below these entries
 * (SOURCE_FILE): the cli tests run scripts/check-lean-seam.mjs over every tracked source file of the repository
 * (`git ls-files`), the root `tests/` and any script under `.tasks/` included.
 */
export const NON_INPUT_PATHS = Object.freeze([
  ".agents/",
  ".github/",
  ".harness/",
  ".plan/",
  ".research/",
  ".tasks/",
  "Contracts/",
  "docs/",
  "features/",
  "AI-VISION.md",
  "LICENSE",
  "PRD.md",
  "QA.html",
  "QA.md",
  "THIRD_PARTY_NOTICES.md",
  "VISION.md",
  "arkit.svg",
  "goal.txt",
])

/** Inputs that live under a NON_INPUT_PATHS directory and are hashed all the same: the equivalence register. */
export const INPUT_EXCEPTIONS = Object.freeze([REGISTER_PATH])

/** The source files the repository-wide scanners read (the union of check-lean-seam's and check-extract-callers' SOURCE). */
export const SOURCE_FILE = /\.(?:ts|mts|cts|tsx|mjs|js|cjs)$/

/**
 * Whether a tracked path is covered by the input hash (D-15 decision 2: package `src`, workspace-dependency `src`,
 * tests, test support, fixtures, vitest and Stryker configs, the skip list, the equivalence register, the lockfile).
 *
 * It is a conservative superset by construction: every tracked path except NON_INPUT_PATHS. A closure computed from
 * the package's own imports is not sound here: package tests reach other packages' `src` by relative imports that
 * package.json does not declare (translate's tests import `../../front/src/…`), read root fixtures, Lean sources, spec
 * files and root scripts through computed paths (`join(REPO, REL)`), and run tools that read the Lake and pnpm
 * configs. Hashing too much costs a re-attestation; hashing too little accepts a stale attestation.
 */
export function isInputPath(file) {
  if (INPUT_EXCEPTIONS.includes(file) || SOURCE_FILE.test(file)) return true
  return !NON_INPUT_PATHS.some((entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry))
}

/**
 * The input hash of a package at commit C: sha256 of the canonical JSON of the package name, the Stryker and Node
 * versions, and every tracked entry at C that isInputPath covers (path, mode and object id, from `git ls-tree -r`).
 * Any change to a covered file, its mode, or a version changes it.
 */
export function inputHash(root, commit, pkg, versions) {
  const listing = execFileSync("git", ["ls-tree", "-r", "-z", "--full-tree", commit], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  const blobs = listing
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => {
      const tab = line.indexOf("\t")
      const [mode, , id] = line.slice(0, tab).split(" ")
      return [line.slice(tab + 1), mode, id]
    })
    .filter(([file]) => isInputPath(file))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return sha256(canonicalJson({ blobs, package: pkg, versions: { node: versions?.node ?? null, stryker: versions?.stryker ?? null } }))
}

/** `git show <commit>:<file>` in `root`, or null when the commit or the file does not exist there. */
export const gitSource = (root) => (commit, file) => {
  try {
    return execFileSync("git", ["show", `${commit}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 })
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Timeout re-confirmation (D-15 decision 9, T-P2-98), the pure part.

/** The 1-minute load at or below which the re-confirmation run may start (PROTOCOL §14's load guard). */
export const LOAD_LIMIT = 24

/** The re-confirmation run's timeoutFactor is this multiple of the factor every earlier run used. */
export const TIMEOUT_FACTOR_MULTIPLIER = 2

/** The id of the re-confirmation run in the evidence. */
export const RECONFIRM_RUN = "reconfirm-timeouts"

/** Stryker's default timeoutFactor, used by a run whose report records none. */
export const DEFAULT_TIMEOUT_FACTOR = 1.5

/**
 * The known-flaky test files of the §11.10 reviews: the tests the handoffs record failing under load and passing when
 * re-run alone. A kill by any test of a listed file is a flaky kill (file granularity: conservative, it re-verifies
 * more, never less). A mutant whose only killers are flaky is re-verified by reconfirmTimeouts. Adding an entry makes
 * the verifier refuse an older attestation that relied on the file without a re-run: re-attest.
 */
export const FLAKY_TESTS = Object.freeze([
  { file: "packages/front/test/scale-sweep.test.ts", reason: "wall-clock bounds on 10,000 to 20,000-interface extractions fail under load (T-P2-65, T-P2-67, T-P2-82, T-P2-106 full gates)" },
  { file: "packages/translate/test/scale-translate.test.ts", reason: "the linear-time ratio tests fail under load (T-P2-33, T-P4-13, T-P4-14; filed as T-TRK-38)" },
  { file: "packages/smt/test/check-isolation.test.ts", reason: "Z3 returns unknown at its budget under load (T-PS-19, T-P2-29, T-P2-43, T-P2-48)" },
  { file: "packages/cli/test/oracle-build.test.ts", reason: "fake-lake tests see empty stdout and stderr under load (§11.10 known flake)" },
  { file: "packages/cli/test/drt.test.ts", reason: "fake-lake tests see empty stdout and stderr under load (T-P0-53, T-P0-64)" },
])

/** Whether a test key (testKey) names a test of a flaky-list file. */
export const isFlakyTest = (key, flaky = FLAKY_TESTS) => flaky.some((entry) => typeof key === "string" && key.startsWith(`${entry.file}@`))

/** A Timeout that is not Hit limit reached: time-based, so load can cause it (D-15 decision 9). */
export const isTimeBasedTimeout = (mutant) => mutant?.status === "Timeout" && !(typeof mutant.statusReason === "string" && mutant.statusReason.startsWith(HIT_LIMIT_REASON))

/** A Killed mutant (killedBy as test keys) whose killers are all known-flaky; a kill naming no test is not one. */
export const isFlakyOnlyKill = (mutant, flaky = FLAKY_TESTS) =>
  mutant?.status === "Killed" && Array.isArray(mutant.killedBy) && mutant.killedBy.length > 0 && mutant.killedBy.every((key) => isFlakyTest(key, flaky))

/**
 * The re-confirmation set of a merged report: `timeBased` (every time-based Timeout), `flakyOnly` (every mutant killed
 * only by known-flaky tests) and `targets`, their union R, each sorted.
 */
export function reconfirmTargets(report, flaky = FLAKY_TESTS) {
  const timeBased = []
  const flakyOnly = []
  for (const [key, { mutant }] of normalizeReport(report).mutants) {
    if (isTimeBasedTimeout(mutant)) timeBased.push(key)
    else if (isFlakyOnlyKill(mutant, flaky)) flakyOnly.push(key)
  }
  return { timeBased: sorted(timeBased), flakyOnly: sorted(flakyOnly), targets: sorted([...timeBased, ...flakyOnly]) }
}

/**
 * The outcome of one mutant of R, from its result in the re-confirmation run (`after`, killedBy as test keys):
 * `{ detected, why }`. A Hit-limit Timeout is detected (deterministic). A time-based Timeout is detected only when the
 * mutant was a time-based Timeout before (`reason` "time-based-timeout"): it timed out again. A Killed mutant is
 * detected when some killer is not known-flaky. Anything else is undetected.
 */
export function judgeReconfirmation(reason, after, flaky = FLAKY_TESTS) {
  if (after === undefined) return { detected: false, why: "the re-run's report does not hold the mutant" }
  if (after.status === "Timeout") {
    if (!isTimeBasedTimeout(after)) return { detected: true, why: "Hit limit reached in the re-run (deterministic)" }
    if (reason === "time-based-timeout") return { detected: true, why: `timed out again at timeoutFactor x${TIMEOUT_FACTOR_MULTIPLIER}` }
    return { detected: false, why: "killed only by known-flaky tests before, a time-based Timeout in the re-run: neither a repeat nor a kill" }
  }
  if (after.status === "Killed") {
    if (!isFlakyOnlyKill(after, flaky)) return { detected: true, why: `killed in the re-run by a test that is not known-flaky${after.killedBy?.length ? ` (${after.killedBy[0].replace("\n", " ")})` : ""}` }
    return { detected: false, why: "killed again only by known-flaky tests" }
  }
  const was = reason === "time-based-timeout" ? "the timeout did not repeat" : "the flaky-only kill did not repeat"
  return { detected: false, why: `${after.status} in the re-run: ${was}` }
}

/** The timeoutFactor of a run, from its report's own config (Stryker's default when the config records none). */
const timeoutFactorOf = (run) => run.report.config?.timeoutFactor ?? DEFAULT_TIMEOUT_FACTOR

/** The one timeoutFactor every run of `runs` used, or an error message. */
export function baseTimeoutFactor(runs) {
  const factors = [...new Set(runs.map(timeoutFactorOf))]
  if (factors.length !== 1 || typeof factors[0] !== "number" || !(factors[0] > 0)) return { error: `the runs before the re-confirmation used timeoutFactor ${JSON.stringify(factors)}, not one positive factor` }
  return { factor: factors[0] }
}

// ---------------------------------------------------------------------------------------------------------------
// The audit profile (D-15 decision 8, T-P2-100), the pure part.

/** The phases of an audit's runs, in the order the runs must come (the re-confirmation stage last). */
export const AUDIT_PHASES = Object.freeze(["A", "B", "C", RECONFIRM_PHASE])

/**
 * The target sets of an audit's Phases B and C, from the merged report of its Phase A (an `ignoreStatic` run), each
 * sorted: `B` = every only-static mutant (Ignored with STATIC_REASON), `C` = every hybrid mutant (static, so covered at
 * load, and run with runtime activation because tests also cover it) that Phase A reported Killed or Timeout. Phase A
 * survivors stay survivors: they are in neither set.
 */
export function auditTargets(report) {
  const B = []
  const C = []
  for (const [key, { mutant }] of normalizeReport(report).mutants) {
    if (mutant.status === "Ignored" && mutant.statusReason === STATIC_REASON) B.push(key)
    else if (mutant.static === true && (mutant.status === "Killed" || mutant.status === "Timeout")) C.push(key)
  }
  return { B: sorted(B), C: sorted(C) }
}

/** The phase of a run: its recorded phase, else the re-confirmation stage for the re-confirmation run, else Phase A. */
export function phaseOf(run, evidence) {
  if (run?.phase !== undefined) return run.phase
  return isObject(evidence?.reconfirmation) && evidence.reconfirmation.run === run?.id ? RECONFIRM_PHASE : "A"
}

/**
 * The phase of every result of the merged evidence (the manifest's record): a cold run produces every mutant of its
 * scope, a seeded run only the mutants it executed (the rest are its seed's results, from an earlier phase). Returns
 * `{ runs: [{ id, phase }], results: { <phase>: count }, keys: { <phase>: [keys] } }`, `keys` listing every phase but
 * A (every other result is Phase A's).
 */
export function resultPhases(evidence) {
  const last = new Map()
  for (const run of evidence.runs) {
    const phase = phaseOf(run, evidence)
    const include = includeOf(run)
    const own = normalizeReport(run.report).mutants
    const fresh = run.kind === "seeded" ? (run.executed ?? []).filter((key) => own.has(key)) : [...own.keys()]
    for (const key of fresh) if (include === undefined || include(own.get(key).file, own.get(key).mutant)) last.set(key, phase)
  }
  const results = {}
  const keys = {}
  for (const key of sorted(last.keys())) {
    const phase = last.get(key)
    results[phase] = (results[phase] ?? 0) + 1
    if (phase !== "A") (keys[phase] ??= []).push(key)
  }
  return { runs: evidence.runs.map((run) => ({ id: run.id, phase: phaseOf(run, evidence) })), results, keys }
}

/**
 * The audit part of verify's `profile` clause: every run's phase is known and the runs come in phase order (A, then at
 * most one B, at most one C, then the re-confirmation run); only a run recorded as Phase A sets `ignoreStatic`, and
 * Phase A's runs agree on it. When Phase A set it, Phase B (Phase C) is one full-scope seeded run, seeded from every
 * earlier run in order, whose targets are exactly auditTargets(Phase A).B (.C), and it may be absent only when that set
 * is empty; when Phase A did not set it, there is no Phase B or C run. Finally no merged mutant is still Ignored for
 * the `ignoreStatic` reason (nothing excluded).
 */
function auditFailures(evidence, includes, merged, fail) {
  const runs = evidence.runs
  const phases = runs.map((run) => phaseOf(run, evidence))
  for (const [index, run] of runs.entries()) {
    const phase = phases[index]
    if (!AUDIT_PHASES.includes(phase)) fail("profile", `run ${run.id} records phase ${JSON.stringify(phase)}, not one of ${AUDIT_PHASES.join(", ")}`)
    else if (phase === RECONFIRM_PHASE && !(isObject(evidence.reconfirmation) && evidence.reconfirmation.run === run.id)) fail("profile", `run ${run.id} records the ${RECONFIRM_PHASE} stage but is not the re-confirmation run`)
    if (run.report.config.ignoreStatic === true && run.phase !== "A") fail("profile", `run ${run.id} set ignoreStatic (the iterate profile), which no attestation accepts`)
  }
  const order = phases.map((phase) => AUDIT_PHASES.indexOf(phase))
  if (order.some((rank, index) => index > 0 && rank < order[index - 1])) fail("profile", `the runs are not in audit order (Phase A, then B, then C, then the re-confirmation): ${phases.join(", ")}`)
  for (const phase of ["B", "C"]) if (phases.filter((p) => p === phase).length > 1) fail("profile", `Phase ${phase} has ${phases.filter((p) => p === phase).length} runs; an audit runs it once`)
  const phaseA = runs.filter((_, index) => phases[index] === "A")
  const statics = phaseA.filter((run) => run.report.config.ignoreStatic === true)
  if (statics.length > 0 && statics.length < phaseA.length) fail("profile", `Phase A mixes runs that set ignoreStatic (${statics.map((run) => run.id).join(", ")}) with runs that did not`)
  const expected = statics.length > 0 ? auditTargets(mergeReports(phaseA.map((run) => ({ report: run.report, include: includes.get(run.id) })))) : { B: [], C: [] }
  const what = { B: "only-static mutant(s)", C: "hybrid mutant(s) Phase A reported Killed or Timeout" }
  for (const phase of ["B", "C"]) {
    const index = phases.indexOf(phase)
    if (index === -1) {
      if (expected[phase].length > 0) fail("profile", `Phase ${phase} is missing: ${expected[phase].length} ${what[phase]} of the ignoreStatic Phase A are not re-measured with full activation: ${few(expected[phase])}`)
      continue
    }
    const run = runs[index]
    if (statics.length === 0) {
      fail("profile", `run ${run.id} is a Phase ${phase} run, but no Phase A run set ignoreStatic, so Phase A already measured every mutant with full activation`)
      continue
    }
    if (run.kind !== "seeded" || run.scope !== "full") fail("profile", `the Phase ${phase} run ${run.id} must be a full-scope seeded run (the seeded primitive)`)
    if (!sameList(run.seedFrom, runs.slice(0, index).map((r) => r.id))) fail("profile", `the Phase ${phase} run ${run.id} must be seeded from every earlier run, in order`)
    if (!sameList(sorted(run.targets ?? []), expected[phase])) fail("profile", `the Phase ${phase} run ${run.id} targets ${(run.targets ?? []).length} mutant(s), not the ${expected[phase].length} ${what[phase]} of Phase A`)
  }
  const ignored = [...normalizeReport(merged).mutants].filter(([, { mutant }]) => mutant.status === "Ignored" && mutant.statusReason === STATIC_REASON).map(([key]) => key)
  if (ignored.length > 0) fail("profile", `${ignored.length} merged mutant(s) are still Ignored for the ignoreStatic reason (an audit excludes nothing): ${few(sorted(ignored))}`)
}

// ---------------------------------------------------------------------------------------------------------------
// The verifier.

/**
 * The keys of a T-P2-94 enumeration, or an error message. `inScope` (file => boolean) restricts it to a scoped
 * attestation's files (D-16): the mutants of other files are dropped, as they are from the merge.
 */
function enumerationKeys(enumeration, pkg, inScope = () => true) {
  if (enumeration?.format !== PLAN_FORMAT) return { error: `the enumeration is not a ${PLAN_FORMAT} plan` }
  if (enumeration.package !== pkg) return { error: `the enumeration is of package "${enumeration.package}", not "${pkg}"` }
  const keys = new Set()
  for (const [file, slot] of Object.entries(enumeration.files ?? {})) {
    if (!inScope(file)) continue
    for (const mutant of slot?.mutants ?? []) {
      if (keys.has(mutant.key)) return { error: `the enumeration lists mutant ${mutant.key} twice` }
      keys.add(mutant.key)
    }
  }
  return { keys }
}

const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => value === b[index])

/** Shows at most a few items of a list in a failure message. */
const few = (items, limit = 3) => `${items.slice(0, limit).join("; ")}${items.length > limit ? `; … (${items.length} in all)` : ""}`

/** The register entries that apply at C, read from git at C (no register at C: none), or a failure. */
function registerAt(readSource, commit) {
  const text = readSource(commit, REGISTER_PATH)
  if (text === null) return { applicable: [] }
  let register
  try {
    register = JSON.parse(text)
  } catch (error) {
    return { failure: `${REGISTER_PATH} at ${commit} does not parse (${error.message})` }
  }
  const failures = validateRegister(register)
  if (failures.length > 0) return { failure: `${REGISTER_PATH} at ${commit} is invalid: ${failures[0]}` }
  return { applicable: applicableEntries(register, commit, readSource).applicable }
}

/**
 * Verifies the evidence of an attestation of `evidence.package` at commit C (D-15 decision 5). Returns
 * `{ verdict, failures, score, merged }`:
 * - `refused`: some clause fails (`failures`, each prefixed with its clause, VERIFY_CLAUSES); the evidence is no
 *   attestation and no score is cited from it;
 * - `red`: every clause holds and the recomputed strict full-denominator score (T-P2-95) is below BREAK;
 * - `green`: every clause holds and the score is at least BREAK.
 *
 * Clauses: every `report.files` source and `testFiles` entry is byte-equal to `git show C:<path>` (source); a package
 * of ATTESTED_SCOPE records that scope with exactly the committed SCOPE_PATH list at C, which then stands for its full
 * mutate scope and restricts the enumeration, and any other package records no scope (scope, D-16); every run
 * had the package's full mutate scope (fullMutateScope), or its recorded shard scope equals the run's real `mutate` and
 * is exact, and the mutants outside it are dropped before the merge (scope); a cold run is non-incremental, and a
 * seeded run is incremental and names its seed runs, its target set R and the mutants it executed (kind); every run's
 * dry run was green (dry-run); every mutant of R was executed, and every other mutant of a seeded run is byte-identical
 * to its seed (the merge of its `seedFrom` runs minus R) or recorded as executed (superset); the merged key set equals
 * the T-P2-94 enumeration at C (enumeration); the profile is `audit`, a run set `ignoreStatic` only as the recorded
 * Phase A of an audit whose Phases B and C re-measure exactly auditTargets of it, and no merged mutant is still
 * Ignored for that reason (profile, T-P2-100: auditFailures); the Stryker version is the one every report names (versions); the input hash is
 * the one recomputed at C (input-hash); every claimed equivalent applies in the committed register at C, and only
 * register entries adjust the score (equivalents). Timeouts (T-P2-98): R = every time-based Timeout and every mutant
 * killed only by known-flaky tests in the merge of the runs before the re-confirmation run is empty, or the evidence's
 * last run is the re-confirmation run (`evidence.reconfirmation.run`): seeded from every earlier run, full scope,
 * targets exactly R, timeoutFactor x2 the earlier runs' one, started after a load sample at most LOAD_LIMIT (timeouts).
 * Each mutant of R is judged from that run's report (judgeReconfirmation); a time-based Timeout that timed out again is
 * a confirmed timeout, and every mutant of the final merge still killed only by known-flaky tests is undetected.
 * `result.reconfirmation` holds the judgement (null when R is empty and no re-confirmation ran).
 *
 * `options`: `root` (the repository, default the current directory), `readSource` ((commit, file) => text | null),
 * `fullScope` (pkg => the full mutate scope; default fullMutateScope), `flakyTests` (default FLAKY_TESTS), `inputHash`
 * ((root, commit, pkg, versions) => hash; default inputHash).
 */
export function verify(evidence, commit, options = {}) {
  const root = options.root ?? process.cwd()
  const readSource = options.readSource ?? gitSource(root)
  const fullScope = options.fullScope ?? fullMutateScope
  const flaky = options.flakyTests ?? FLAKY_TESTS
  const hashInputs = options.inputHash ?? inputHash
  const failures = []
  const fail = (clause, message) => failures.push(`${clause}: ${message}`)
  const refused = () => ({ verdict: "refused", failures, score: null, merged: null, reconfirmation: null, scope: evidence?.scope ?? null })

  // format
  if (!isObject(evidence) || evidence.format !== EVIDENCE_FORMAT) {
    fail("format", `the evidence is not ${EVIDENCE_FORMAT}`)
    return refused()
  }
  // A runner job record (T-P2-156: a survey or a guard census) is progress evidence only, never an attestation (D-15
  // decision 1, D-16 decision 3), whatever its runs would score.
  if (evidence.attestation === false || JOB_KINDS.includes(evidence.kind)) {
    fail("format", `a ${JOB_KINDS.includes(evidence.kind) ? evidence.kind : "non-attestation"} record is not an attestation (attestation: ${JSON.stringify(evidence.attestation)}, D-16, T-P2-156)`)
    return refused()
  }
  const pkg = evidence.package
  if (typeof pkg !== "string" || !/^[a-z][a-z0-9-]*$/.test(pkg)) fail("format", "package must be a package name")
  if (typeof commit !== "string" || !/^[0-9a-f]{40}$/.test(commit)) fail("format", `the commit to verify at must be a full sha; got ${JSON.stringify(commit)}`)
  else if (evidence.commit !== commit) fail("format", `the evidence is of commit ${evidence.commit}, not ${commit}`)
  if (!Array.isArray(evidence.runs) || evidence.runs.length === 0) fail("format", "runs must be a non-empty array")
  else {
    const ids = evidence.runs.map((run) => run?.id)
    if (ids.some((id) => typeof id !== "string" || id === "") || new Set(ids).size !== ids.length) fail("format", "every run needs a unique non-empty string id")
    for (const run of evidence.runs) if (!isObject(run?.report) || !isObject(run.report.files)) fail("format", `run ${run?.id} has no mutation-testing report`)
  }
  if (failures.length > 0) return refused()

  // source: byte-equality with C
  for (const run of evidence.runs) {
    for (const [file, slot] of Object.entries(run.report.files)) {
      const atC = readSource(commit, file)
      if (atC === null) fail("source", `run ${run.id}: ${file} does not exist at ${commit}`)
      else if (slot?.source !== atC) fail("source", `run ${run.id}: ${file} differs from git show ${commit}:${file}`)
    }
    for (const [file, slot] of Object.entries(run.report.testFiles ?? {})) {
      if (file === "") {
        fail("source", `run ${run.id}: the report has tests without a test file, which cannot be compared with ${commit}`)
        continue
      }
      const atC = readSource(commit, file)
      if (atC === null) fail("source", `run ${run.id}: test file ${file} does not exist at ${commit}`)
      else if (slot?.source !== atC) fail("source", `run ${run.id}: test file ${file} differs from git show ${commit}:${file}`)
    }
    // Every test a result names must be a test of a compared test file, and a run with Killed mutants must carry its
    // tests: otherwise a report with its testFiles removed would pass this clause without comparing any test byte.
    const testIds = new Set()
    for (const slot of Object.values(run.report.testFiles ?? {})) for (const test of slot?.tests ?? []) testIds.add(test?.id)
    const unresolved = new Set()
    let killed = 0
    for (const slot of Object.values(run.report.files)) {
      for (const mutant of slot?.mutants ?? []) {
        for (const id of [...(mutant?.killedBy ?? []), ...(mutant?.coveredBy ?? [])]) if (!testIds.has(id)) unresolved.add(String(id))
        if (mutant?.status === "Killed") killed++
      }
    }
    if (unresolved.size > 0) fail("source", `run ${run.id}: ${unresolved.size} test id(s) in killedBy/coveredBy name no test of the report's testFiles, so those tests cannot be compared with ${commit}: ${few(sorted(unresolved))}`)
    if (killed > 0 && testIds.size === 0) fail("source", `run ${run.id}: ${killed} mutant(s) are Killed but the report carries no tests, so no test can be compared with ${commit}`)
  }

  // scope (D-16): a package of ATTESTED_SCOPE is attested over its committed scope at C, which is then the run's full
  // scope; the merge and the enumeration hold that scope's files only.
  let full = fullScope(pkg)
  let inScope = () => true
  const wanted = ATTESTED_SCOPE[pkg]
  if (wanted === undefined) {
    if (evidence.scope !== undefined) fail("scope", `${pkg} is attested whole, but the evidence records the scope ${JSON.stringify(evidence.scope?.name ?? evidence.scope)}; only ${Object.entries(ATTESTED_SCOPE).map(([p, n]) => `${p} (${n})`).join(", ")} records one (D-16)`)
  } else if (!isObject(evidence.scope) || evidence.scope.name === undefined) {
    fail("scope", `a ${pkg} attestation records its scope ${wanted} (D-16); this evidence records none, so it is a whole-package measurement, not a ${wanted} attestation`)
  } else if (evidence.scope.name !== wanted) {
    fail("scope", `a ${pkg} attestation is a ${wanted} attestation (D-16), not ${JSON.stringify(evidence.scope.name)}; ${Object.keys(SCOPES).filter((n) => n !== wanted).join(", ")} is advisory and never attested`)
  } else {
    let committed
    try {
      committed = scopesAt(readSource, commit)[wanted]
    } catch (error) {
      fail("scope", `the ${wanted} scope cannot be read at ${commit}: ${error.message}`)
    }
    if (committed !== undefined) {
      const files = Array.isArray(evidence.scope.files) ? evidence.scope.files : []
      if (!sameList(files, committed)) {
        const missing = committed.filter((file) => !files.includes(file))
        const extra = files.filter((file) => !committed.includes(file))
        fail("scope", `the recorded ${wanted} scope (${files.length} file(s)) is not ${SCOPE_PATH}#${wanted} at ${commit} (${committed.length} file(s))${missing.length > 0 ? `; missing ${few(missing)}` : ""}${extra.length > 0 ? `; not listed ${few(extra)}` : ""}${missing.length + extra.length === 0 ? "; another order" : ""}`)
      } else {
        full = committed
        const members = new Set(committed)
        inScope = (file) => members.has(file)
      }
    }
  }

  // scope and kind
  const includes = new Map()
  for (const run of evidence.runs) {
    const config = run.report.config
    if (!isObject(config) || !Array.isArray(config.mutate)) {
      fail("scope", `run ${run.id}: the report records no config.mutate, so its real scope is unknown`)
      continue
    }
    if (run.scope === "full") {
      if (!sameList(config.mutate, full)) fail("scope", `run ${run.id} is recorded full-scope but mutated ${JSON.stringify(config.mutate)}, not the full scope ${JSON.stringify(full)}`)
      else includes.set(run.id, undefined)
    } else {
      try {
        parseScope(run.scope)
      } catch (error) {
        fail("scope", `run ${run.id}: the scope is neither "full" nor a recorded exact shard scope (${error.message})`)
        continue
      }
      if (!sameList(config.mutate, run.scope)) fail("scope", `run ${run.id}: the recorded shard scope ${JSON.stringify(run.scope)} is not the run's real mutate ${JSON.stringify(config.mutate)}`)
      else includes.set(run.id, includeOf(run))
    }
  }
  const earlier = new Set()
  for (const run of evidence.runs) {
    const incremental = run.report.config?.incremental === true
    if (run.kind === "cold") {
      if (incremental) fail("kind", `run ${run.id} is recorded cold but ran incrementally (config.incremental)`)
    } else if (run.kind === "seeded") {
      if (!incremental) fail("kind", `run ${run.id} is recorded seeded but did not run incrementally`)
      if (!Array.isArray(run.seedFrom) || run.seedFrom.length === 0 || run.seedFrom.some((id) => !earlier.has(id))) fail("kind", `run ${run.id}: seedFrom must name earlier runs`)
      if (!Array.isArray(run.targets) || !Array.isArray(run.executed)) fail("kind", `run ${run.id}: a seeded run records its targets (R) and the mutants it executed`)
    } else fail("kind", `run ${run.id}: kind must be "cold" or "seeded"; got ${JSON.stringify(run.kind)}`)
    earlier.add(run.id)
  }

  // dry run
  for (const run of evidence.runs) if (run.dryRun !== "green") fail("dry-run", `run ${run.id}: the dry run is not recorded green`)
  if (failures.length > 0) return refused()

  // superset: the seeded primitive's guarantee
  const byId = new Map(evidence.runs.map((run) => [run.id, run]))
  for (const run of evidence.runs.filter((r) => r.kind === "seeded")) {
    const own = normalizeReport(run.report).mutants
    const include = includes.get(run.id)
    const targets = new Set(run.targets)
    const executed = new Set(run.executed)
    const seed = normalizeReport(withoutTargets(mergeReports(run.seedFrom.map((id) => ({ report: byId.get(id).report, include: includes.get(id) }))), run.targets)).mutants
    const notExecuted = [...targets].filter((key) => !executed.has(key))
    if (notExecuted.length > 0) fail("superset", `run ${run.id}: ${notExecuted.length} mutant(s) of R were not executed: ${few(notExecuted)}`)
    const outsideR = [...targets].filter((key) => !own.has(key) || (include !== undefined && !include(own.get(key).file, own.get(key).mutant)))
    if (outsideR.length > 0) fail("superset", `run ${run.id}: ${outsideR.length} mutant(s) of R are not in the run's scope or report: ${few(outsideR)}`)
    const unknown = [...executed].filter((key) => !own.has(key))
    if (unknown.length > 0) fail("superset", `run ${run.id}: ${unknown.length} executed mutant(s) are not in its report: ${few(unknown)}`)
    const drifted = []
    for (const [key, { file, mutant }] of own) {
      if (executed.has(key) || targets.has(key) || (include !== undefined && !include(file, mutant))) continue
      const seeded = seed.get(key)
      if (seeded === undefined || resultFingerprint(seeded.mutant) !== resultFingerprint(mutant)) drifted.push(key)
    }
    if (drifted.length > 0) fail("superset", `run ${run.id}: ${drifted.length} mutant(s) neither executed nor byte-identical to the seed: ${few(drifted)}`)
  }

  // timeouts: every time-based Timeout and flaky-only kill re-run (D-15 decision 9)
  const reconfirmation = judgeTimeouts(evidence, includes, flaky, fail)

  // enumeration: the merged key set equals the enumeration at C
  const merged = mergeReports(evidence.runs.map((run) => ({ report: run.report, include: includes.get(run.id) })))
  const mergedKeys = new Set(reportKeys(merged))
  const enumerated = enumerationKeys(evidence.enumeration, pkg, inScope)
  if (enumerated.error !== undefined) fail("enumeration", enumerated.error)
  else {
    const missing = sorted([...enumerated.keys].filter((key) => !mergedKeys.has(key)))
    const extra = sorted([...mergedKeys].filter((key) => !enumerated.keys.has(key)))
    if (missing.length > 0) fail("enumeration", `${missing.length} enumerated mutant(s) are missing from the merged report: ${few(missing)}`)
    if (extra.length > 0) fail("enumeration", `${extra.length} merged mutant(s) are not in the enumeration at ${commit}: ${few(extra)}`)
  }

  // profile: the audit profile, Phases A to C (T-P2-100)
  if (evidence.profile !== "audit") fail("profile", `profile ${JSON.stringify(evidence.profile)} is recorded, and only an audit profile is an attestation`)
  auditFailures(evidence, includes, merged, fail)

  // versions
  const versions = evidence.versions
  if (!isObject(versions) || typeof versions.stryker !== "string" || typeof versions.node !== "string" || versions.node === "") fail("versions", "versions must record the Stryker and Node versions")
  else for (const run of evidence.runs) if (run.report.framework?.version !== versions.stryker) fail("versions", `run ${run.id} ran Stryker ${run.report.framework?.version}, not the recorded ${versions.stryker}`)

  // input hash
  if (failures.every((failure) => !failure.startsWith("versions: "))) {
    let expected
    try {
      expected = hashInputs(root, commit, pkg, versions)
    } catch (error) {
      fail("input-hash", `cannot hash the inputs at ${commit} (${error.message.split("\n")[0]})`)
    }
    if (expected !== undefined && evidence.inputHash !== expected) fail("input-hash", `the recorded input hash ${evidence.inputHash} is not the hash at ${commit} (${expected})`)
  }

  // equivalents: only the committed register
  const register = registerAt(readSource, commit)
  if (register.failure !== undefined) fail("equivalents", register.failure)
  else if (evidence.equivalents !== undefined) {
    const known = new Set(register.applicable.map(entryKey))
    const claimed = Array.isArray(evidence.equivalents) ? evidence.equivalents : [evidence.equivalents]
    const foreign = claimed.filter((key) => !known.has(typeof key === "string" ? key : key?.key))
    if (foreign.length > 0) fail("equivalents", `${foreign.length} claimed equivalent(s) are not applicable entries of the committed register ${REGISTER_PATH} at ${commit}: ${few(foreign.map(String))}`)
  }
  if (failures.length > 0) return refused()

  const unconfirmedKills = [...normalizeReport(merged).mutants].filter(([, { mutant }]) => isFlakyOnlyKill(mutant, flaky)).map(([key]) => key)
  const confirmedTimeouts = (reconfirmation?.outcomes ?? []).filter((outcome) => outcome.reason === "time-based-timeout" && outcome.detected && outcome.after === "Timeout").map((outcome) => outcome.key)
  const score = fullDenominatorScore(merged, { enumerated: enumerated.keys, register: register.applicable, confirmedTimeouts, unconfirmedKills })
  return { verdict: score.strict !== null && score.strict >= BREAK ? "green" : "red", failures, score, merged, reconfirmation, scope: evidence.scope ?? null }
}

/**
 * The `timeouts` clause of verify: checks the re-confirmation run against R (the merge of the runs before it) and
 * judges each mutant of R from that run's report. Returns the judgement `{ run, loadLimit, loadSamples, factor,
 * timeoutFactor: { base, rerun }, outcomes: [{ key, reason, before, after, detected, why }] }`, or null when R is
 * empty and no re-confirmation ran (or a failure was recorded).
 */
function judgeTimeouts(evidence, includes, flaky, fail) {
  const record = evidence.reconfirmation
  const runs = evidence.runs
  const last = runs[runs.length - 1]
  if (record === undefined) {
    const { timeBased, flakyOnly } = reconfirmTargets(mergeReports(runs.map((run) => ({ report: run.report, include: includes.get(run.id) }))), flaky)
    if (timeBased.length > 0) fail("timeouts", `${timeBased.length} time-based Timeout(s) are unconfirmed (no re-confirmation run, D-15 decision 9): ${few(timeBased)}`)
    if (flakyOnly.length > 0) fail("timeouts", `${flakyOnly.length} mutant(s) killed only by known-flaky tests are not re-verified (no re-confirmation run): ${few(flakyOnly)}`)
    return null
  }
  if (!isObject(record) || record.run !== last.id || runs.length < 2) {
    fail("timeouts", `the re-confirmation record must name the evidence's last run, after at least one other run; it names ${JSON.stringify(record?.run)}`)
    return null
  }
  const before = runs.slice(0, -1)
  const failuresBefore = []
  const local = (message) => {
    failuresBefore.push(message)
    fail("timeouts", message)
  }
  const pre = mergeReports(before.map((run) => ({ report: run.report, include: includes.get(run.id) })))
  const { timeBased, targets } = reconfirmTargets(pre, flaky)
  if (last.kind !== "seeded" || last.scope !== "full") local(`the re-confirmation run ${last.id} must be a full-scope seeded run (the seeded primitive)`)
  if (!sameList(last.seedFrom, before.map((run) => run.id))) local(`the re-confirmation run ${last.id} must be seeded from every earlier run, in order`)
  if (!sameList(sorted(last.targets ?? []), targets)) local(`the re-confirmation run ${last.id} targets ${JSON.stringify(last.targets)}, not R = ${JSON.stringify(targets)} (every time-based Timeout and flaky-only kill before it)`)
  const base = baseTimeoutFactor(before)
  const rerun = last.report.config?.timeoutFactor
  if (base.error !== undefined) local(base.error)
  else if (rerun !== base.factor * TIMEOUT_FACTOR_MULTIPLIER) local(`the re-confirmation run ${last.id} used timeoutFactor ${JSON.stringify(rerun)}, not x${TIMEOUT_FACTOR_MULTIPLIER} the earlier runs' ${base.factor}`)
  const samples = record.loadSamples
  if (!Array.isArray(samples) || samples.length === 0 || samples.some((load) => typeof load !== "number" || !Number.isFinite(load) || load < 0)) local("the re-confirmation record holds no load samples")
  else if (samples[samples.length - 1] > LOAD_LIMIT) local(`the re-confirmation run started at 1-minute load ${samples[samples.length - 1]}, above ${LOAD_LIMIT}`)
  if (failuresBefore.length > 0) return null
  const own = normalizeReport(last.report).mutants
  const preMutants = normalizeReport(pre).mutants
  const timeBasedSet = new Set(timeBased)
  const outcomes = targets.map((key) => {
    const reason = timeBasedSet.has(key) ? "time-based-timeout" : "flaky-only-kill"
    const after = own.get(key)?.mutant
    return { key, reason, before: preMutants.get(key).mutant.status, after: after?.status ?? null, ...judgeReconfirmation(reason, after, flaky) }
  })
  return { run: last.id, loadLimit: LOAD_LIMIT, loadSamples: samples, factor: TIMEOUT_FACTOR_MULTIPLIER, timeoutFactor: { base: base.factor, rerun }, outcomes }
}

// ---------------------------------------------------------------------------------------------------------------
// The same-commit seeded re-run primitive (Stryker in a worker process).

/** What the worker's reporter saw.
 * @type {{ dryRun?: unknown, plans: { key: string, plan: string }[] | undefined, report: object | undefined }} */
export const recorded = { dryRun: undefined, plans: undefined, report: undefined }

/** Copies the plan: each planned mutant's key (relative to `root`) and its plan kind (Run or EarlyResult). */
export function recordPlan(event, root, into = recorded) {
  if (into.plans !== undefined) throw new Error("the mutation plan was announced twice")
  into.plans = event.mutantPlans.map(({ plan, mutant }) => {
    const file = path.relative(root, mutant.fileName).split(path.sep).join("/")
    const location = { start: { line: mutant.location.start.line + 1, column: mutant.location.start.column + 1 }, end: { line: mutant.location.end.line + 1, column: mutant.location.end.column + 1 } }
    return { key: mutantKey(file, { mutatorName: mutant.mutatorName, replacement: mutant.replacement, location }), plan }
  })
}

class LedgerReporter {
  static inject = []
  onDryRunCompleted(event) {
    recorded.dryRun = event.result?.status
  }
  onMutationTestingPlanReady(event) {
    recordPlan(event, process.cwd())
  }
  onMutationTestReportReady(report) {
    // A copy without a JSON round trip: the text of a large report exceeds V8's string limit (T-P4-25).
    recorded.report = structuredClone(report)
  }
}

/** The plugin declaration (the shape `declareClassPlugin(PluginKind.Reporter, …)` of @stryker-mutator/api returns). */
export const strykerPlugins = [{ kind: "Reporter", name: REPORTER, injectableClass: LedgerReporter }]

/**
 * The mutants a seeded run executed: every mutant planned to Run, and every mutant decided early (NoCoverage, Ignored)
 * that the seed did not hold, so its result was not reused. A reused result is an early result whose key is in the seed.
 */
export function executedOf(plans, seedKeys) {
  const seed = new Set(seedKeys)
  return sorted(plans.filter(({ key, plan }) => plan === "Run" || !seed.has(key)).map(({ key }) => key))
}

/**
 * The Stryker options of a seeded run over its config file: the seed as the incremental file, incremental on and
 * `force` off (so Stryker reuses what the seed holds), the ledger reporter alone, and `timeoutFactor` when one is
 * given (the timeout re-confirmation's x2). The worker's environment drops TSL_STRYKER_MUTATE, so the run has the
 * package's full scope; `mutate` is set only to a scoped attestation's committed scope (scopeMutate, D-16).
 * @param {{ plugins?: readonly string[], [option: string]: unknown }} base
 * @param {string} configFile @param {string} seedFile @param {string} pluginPath @param {number} [timeoutFactor] @param {readonly string[]} [mutate]
 * @returns {{ configFile: string, plugins: string[], reporters: string[], incremental: boolean, incrementalFile: string, force: boolean, timeoutFactor?: number, mutate?: readonly string[] }}
 */
export function seededOptions(base, configFile, seedFile, pluginPath, timeoutFactor, mutate) {
  const options = { configFile, plugins: [...(base.plugins ?? []), pluginPath], reporters: [REPORTER], incremental: true, incrementalFile: seedFile, force: false }
  if (timeoutFactor !== undefined) options.timeoutFactor = timeoutFactor
  if (mutate !== undefined) options.mutate = mutate
  return options
}

/**
 * The environment variable naming the package scope of a worker's run (D-16): set only from a run's `env`, never
 * from the caller's shell (workerEnv), to a scope of ATTESTED_SCOPE or an advisory scope of SCOPES.
 */
export const SCOPE_ENV = "TSL_LEDGER_SCOPE"

/**
 * The environment variable naming the explicit `mutate` list (comma-separated repository paths) of a runner job's cold
 * survey run (T-P2-156, D-16 decision 3): set only from a run's `env`, never from the caller's shell (workerEnv), and
 * never together with SCOPE_ENV. A run it narrows is a survey, never attestation evidence: the verifier's `scope`
 * clause refuses any run that is neither full scope nor the committed scoped list.
 */
export const MUTATE_ENV = "TSL_LEDGER_MUTATE"

/**
 * The kinds of a runner job record (T-P2-156): evidence that carries one of them, or `attestation: false`, is a
 * non-attestation record, and verify refuses it before any other clause (D-15 decision 1: progress evidence only).
 */
export const JOB_KINDS = Object.freeze(["survey", "guard-census"])

/**
 * The `mutate` of a scoped run: the committed list SCOPE_PATH#`name` in the checkout `root` (the worktree at C, so
 * the verifier's `git show C:` reads the same bytes), exactly as listed. Throws on an unknown scope, an unreadable
 * file or an empty list (a run that mutates nothing is no measurement).
 */
export function scopeMutate(root, name) {
  if (!Object.hasOwn(SCOPES, name)) throw new Error(`${SCOPE_ENV}=${JSON.stringify(name)} is not a scope of ${SCOPE_PATH} (${Object.keys(SCOPES).join(", ")})`)
  const files = parseScopeFile(readFileSync(path.join(root, SCOPE_PATH), "utf8"))[name]
  if (files.length === 0) throw new Error(`${SCOPE_PATH}#${name} is empty: nothing to mutate`)
  return files
}

/**
 * The worker environment: the caller's, with any mutate narrowing and incremental switch removed. The profile, the
 * phase and the package scope (TSL_STRYKER_PROFILE, TSL_STRYKER_PHASE, SCOPE_ENV) come only from `extra`, never from
 * the caller's shell.
 */
export function workerEnv(base, extra = {}) {
  const env = { ...base }
  delete env.TSL_STRYKER_PROFILE
  delete env.TSL_STRYKER_PHASE
  delete env[SCOPE_ENV]
  delete env[MUTATE_ENV]
  Object.assign(env, extra)
  delete env.TSL_STRYKER_MUTATE
  delete env.TSL_STRYKER_INCREMENTAL
  return env
}

const SELF = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(SELF), "..")

/** The grace (ms) between SIGTERM and SIGKILL of a stopped worker's process group (stopWorker). */
export const WORKER_KILL_GRACE_MS = 30_000

/**
 * Stops a worker started in a process group of its own (pid = the group id), Stryker's test runners included: SIGTERM
 * to the group, then SIGKILL after `grace` ms unless `exited()` says it is gone. `kill` is process.kill (a test's fake).
 * @param {number} pid
 * @param {{ kill?: (pid: number, signal: string) => unknown, exited?: () => boolean, grace?: number, later?: (then: () => void, ms: number) => unknown }} [how] */
export function stopWorker(pid, { kill = process.kill.bind(process), exited = () => false, grace = WORKER_KILL_GRACE_MS, later = (fn, ms) => setTimeout(fn, ms).unref?.() } = {}) {
  const signalGroup = (name) => {
    try {
      kill(-pid, name)
    } catch {
      // the group is already gone
    }
  }
  signalGroup("SIGTERM")
  later(() => {
    if (!exited()) signalGroup("SIGKILL")
  }, grace)
}

/**
 * Spawns a worker process (`command` `args`, stdout and stderr to this process's stderr) and resolves its exit status
 * (1 when a signal ended it). With an AbortSignal `signal` the worker runs in a process group of its own and, when the
 * signal aborts, the whole group is stopped (`stop`, default stopWorker) and the promise resolves `"aborted"` (at once,
 * spawning nothing, when the signal is already aborted).
 * @param {string} command @param {readonly string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, signal?: AbortSignal | undefined, stop?: (pid: number, how: { exited: () => boolean }) => unknown }} [how]
 * @returns {Promise<number | "aborted">} */
export function spawnWorker(command, args, { cwd, env, signal, stop = stopWorker } = {}) {
  // A signal that is already aborted starts nothing.
  if (signal?.aborted) return Promise.resolve("aborted")
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", 2, 2], detached: signal !== undefined })
    let exited = false
    const onAbort = () => stop(child.pid, { exited: () => exited })
    child.on("error", reject)
    child.on("exit", (code, sig) => {
      exited = true
      signal?.removeEventListener("abort", onAbort)
      resolve(signal?.aborted ? "aborted" : sig ? 1 : code)
    })
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

/**
 * Runs the worker in `root` and returns what its reporter recorded, plus the load sampled before and after. With an
 * AbortSignal `signal` (the runner's in-run budget, D-20 decision 1) the worker runs in a process group of its own,
 * stopped as a whole (stopWorker) when the signal aborts, and the run rejects with the signal's reason (spawnWorker; a
 * signal that is already aborted starts nothing).
 */
async function runWorker(mode, root, configFile, seedFile, extraEnv, timeoutFactor, signal) {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-"))
  const out = path.join(dir, "out.json")
  try {
    const before = loadavg()[0]
    const status = await spawnWorker(process.execPath, [SELF, "--worker", mode, configFile, seedFile ?? "-", out, timeoutFactor === undefined ? "-" : String(timeoutFactor)], { cwd: root, env: workerEnv(process.env, extraEnv), signal })
    if (status === "aborted") throw signal.reason
    if (status !== 0) throw new Error(`the ${mode} run's worker exited ${status}: Stryker failed (see its log above; the dry run must be green)`)
    return { ...readJsonFile(out), sampledLoad: [before, loadavg()[0]] }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const dryRunOf = (status) => (status === "complete" ? "green" : `not green (${status})`)

/**
 * A cold (non-incremental) full-scope Stryker run at the commit checked out in `root`, as an evidence run
 * `{ id, kind: "cold", scope: "full", dryRun, report, sampledLoad }`. `options` as for seededRerun.
 */
export async function coldRun(options = {}) {
  const raw = await runWorker("cold", options.root ?? ROOT, options.configFile ?? "stryker.config.mjs", undefined, options.env, undefined, options.signal)
  return { id: options.id ?? "cold", kind: "cold", scope: "full", dryRun: dryRunOf(raw.dryRun), report: raw.report, sampledLoad: raw.sampledLoad }
}

/**
 * The same-commit seeded re-run primitive (D-15 decision 4): at the commit checked out in `root`, a full-scope
 * incremental Stryker run seeded with `seed` (a merged report at that commit) minus the target set R (`targets`).
 * Returns the evidence run `{ id, kind: "seeded", scope: "full", dryRun, report, seedFrom, targets, executed,
 * sampledLoad }`. The guarantee is a superset of R: Stryker also re-runs mutants whose per-test coverage changed in
 * the new dry run, and `executed` records every mutant whose result is fresh. It never claims to re-test exactly R.
 *
 * `options`: `root`, `configFile` (default stryker.config.mjs), `env` (extra environment, e.g. TSL_STRYKER_PACKAGE),
 * `id`, `seedFrom` (the ids of the runs the seed merges), `timeoutFactor` (Stryker's, when not the config's), `signal`
 * (an AbortSignal that stops the run, the runner's in-run budget), `worker` ((mode, root, configFile, seedFile, env,
 * timeoutFactor, signal) => what the worker recorded; default the Stryker worker, tests pass a fake that reads the seed
 * file).
 */
export async function seededRerun(seed, targets, options = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-seed-"))
  const seedFile = path.join(dir, "seed.json")
  const seeded = withoutTargets(seed, targets)
  try {
    writeSeedFile(seedFile, seeded)
    const raw = await (options.worker ?? runWorker)("seeded", options.root ?? ROOT, options.configFile ?? "stryker.config.mjs", seedFile, options.env, options.timeoutFactor, options.signal)
    return {
      id: options.id ?? "seeded",
      kind: "seeded",
      scope: "full",
      dryRun: dryRunOf(raw.dryRun),
      report: raw.report,
      seedFrom: options.seedFrom ?? [],
      targets: sorted(targets),
      executed: executedOf(raw.plans, reportKeys(seeded)),
      sampledLoad: raw.sampledLoad,
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Writes the seed of a seeded run to `file` for Stryker (T-P4-25): compactTestIds of `seed`, in chunks. Stryker reads
 * the file with one JSON.parse, so a seed whose text still exceeds MAX_STRING is refused here, before Stryker starts.
 * Returns the number of characters written.
 */
export function writeSeedFile(file, seed, { limit = MAX_STRING } = {}) {
  const chars = writeJsonFile(file, compactTestIds(seed))
  if (chars > limit) {
    rmSync(file, { force: true })
    throw new Error(`the seed is ${chars} characters even with short test ids, above the ${limit} Stryker can read as one string`)
  }
  return chars
}

/**
 * Whether a Stryker failure of a seeded run is only its own write of the incremental file after the run (T-P4-25):
 * Stryker writes `JSON.stringify(report, null, 2)` to the seed file after it handed the complete report to the ledger
 * reporter (mutation-test-report-helper.js reportAll), and that text can exceed V8's string limit. The seed file is
 * this run's temporary, removed unread, so the recorded report stands.
 */
export function isSeedWriteOverflow(error, mode, into = recorded) {
  return mode === "seeded" && into.report !== undefined && into.plans !== undefined && error instanceof RangeError && /Invalid string length/.test(error.message)
}

/**
 * Runs Stryker (`run`, the worker's `runMutationTest`) and returns once it is done; a failure that isSeedWriteOverflow
 * accepts is reported on `warn` and does not fail the run, any other failure is thrown.
 * @param {() => Promise<unknown>} run @param {string} mode @param {typeof recorded} [into] @param {(line: string) => unknown} [warn]
 */
export async function runStryker(run, mode, into = recorded, warn = (line) => console.error(line)) {
  try {
    await run()
  } catch (error) {
    if (!isSeedWriteOverflow(error, mode, into)) throw error
    warn(`mutation-ledger worker: Stryker's own write of the temporary seed file failed after the report was recorded (${error.message}); the file is never read, the recorded report stands`)
  }
}

/**
 * The Stryker options of a cold run over its config file: incremental off, the ledger reporter alone; `mutate` is
 * overridden only by a scoped attestation's committed scope (scopeMutate, D-16), else the package's full scope.
 * @param {{ plugins?: readonly string[], [option: string]: unknown }} base @param {string} configFile @param {string} pluginPath @param {readonly string[]} [mutate]
 * @returns {{ configFile: string, plugins: string[], reporters: string[], incremental: boolean, mutate?: readonly string[] }}
 */
export function coldOptions(base, configFile, pluginPath, mutate) {
  const options = { configFile, plugins: [...(base.plugins ?? []), pluginPath], reporters: [REPORTER], incremental: false }
  if (mutate !== undefined) options.mutate = mutate
  return options
}

/**
 * The `mutate` a worker's run overrides, from its environment `env` in the checkout `root`: the committed scoped list
 * of SCOPE_ENV (scopeMutate), the survey list of MUTATE_ENV (T-P2-156), or undefined (the package's full scope).
 * Throws when both are set: a run is an attestation scope or a survey list, never both.
 */
export function workerMutate(env, root) {
  const scope = env[SCOPE_ENV]
  const listed = env[MUTATE_ENV]
  const hasScope = scope !== undefined && scope !== ""
  const hasList = listed !== undefined && listed !== ""
  if (hasScope && hasList) throw new Error(`${SCOPE_ENV} and ${MUTATE_ENV} are exclusive: a run is an attestation scope or a survey list, never both`)
  if (hasScope) return scopeMutate(root, scope)
  return hasList ? listed.split(",") : undefined
}

/** The worker: Stryker in-process over `configFile` with the ledger reporter (and the seed); writes what it recorded. */
async function worker(mode, configFile, seedFile, out, timeoutFactor) {
  const base = (await import(pathToFileURL(path.resolve(configFile)).href)).default
  const { Stryker } = await import("@stryker-mutator/core")
  const factor = timeoutFactor === undefined || timeoutFactor === "-" ? undefined : Number(timeoutFactor)
  const mutate = workerMutate(process.env, process.cwd())
  const options = mode === "seeded" ? seededOptions(base, configFile, seedFile, SELF, factor, mutate) : coldOptions(base, configFile, SELF, mutate)
  await runStryker(() => new Stryker(options).runMutationTest(), mode)
  if (recorded.plans === undefined || recorded.report === undefined) throw new Error("Stryker announced no plan or no report (the ledger reporter did not run)")
  writeJsonFile(out, recorded)
}

// ---------------------------------------------------------------------------------------------------------------
// The audit run (D-15 decision 8, T-P2-100).

/**
 * Why a run cannot stand as the Phase A an audit resumes from (T-P4-25), or null when it can: it must be what auditRuns
 * itself records for Phase A and what verify requires of it: run `phase-A` of phase A, cold, full scope, a green dry
 * run, and a report whose own config is not incremental. verify then checks it like any other run (source, scope,
 * enumeration, input hash): the saved Phase A is evidence of the same run, not a new kind.
 */
export function isResumablePhaseA(run) {
  if (!isObject(run)) return "it is not a run"
  if (run.id !== "phase-A" || run.phase !== "A") return `it is run ${JSON.stringify(run.id)} of phase ${JSON.stringify(run.phase)}, not run "phase-A" of phase A`
  if (run.kind !== "cold" || run.scope !== "full") return `it is a ${run.kind} run of scope ${JSON.stringify(run.scope)}, not a cold full-scope run`
  if (run.dryRun !== "green") return `its dry run is ${JSON.stringify(run.dryRun)}, not green`
  if (!isObject(run.report) || !isObject(run.report.files)) return "it has no mutation-testing report"
  if (run.report.config?.incremental === true) return "its report ran incrementally"
  return null
}

/**
 * The runs of an audit of one package at the commit checked out in `root`, all at full scope (D-15 decision 8):
 * - Phase A (id `phase-A`): the iterate run, a cold run with TSL_STRYKER_PROFILE=audit and TSL_STRYKER_PHASE=A, so
 *   `ignoreStatic` is the profile table's Phase A setting for the package;
 * - when Phase A set `ignoreStatic`: Phase B (`phase-B`), the seeded primitive over Phase A minus R = exactly its
 *   only-static mutants, and Phase C (`phase-C`), the seeded primitive over Phases A and B minus R = every hybrid
 *   mutant Phase A reported Killed or Timeout (auditTargets of Phase A), each with TSL_STRYKER_PHASE=B or C, so
 *   `ignoreStatic` is off: every test runs, with static activation and a full reload. A phase whose R is empty is
 *   not run. Phase A survivors stay survivors.
 * Returns the runs, each recording its phase, in the order the verifier requires; the caller adds the enumeration,
 * versions and input hash, and `attest` re-confirms the timeouts after Phase C.
 *
 * `options`: `root`, `configFile`, `env` (extra environment, e.g. TSL_STRYKER_PACKAGE), `cold` and `seeded` (the run
 * functions, default coldRun and seededRerun; tests pass fakes), `phaseA` (a Phase A run of this commit that an
 * earlier attempt saved: used instead of a new cold run once isResumablePhaseA accepts it) and `onPhaseA` (called with
 * a new Phase A run before Phase B starts, e.g. to save it; T-P4-25).
 */
export async function auditRuns(options = {}) {
  const cold = options.cold ?? coldRun
  const seeded = options.seeded ?? seededRerun
  const common = { root: options.root, configFile: options.configFile }
  const envOf = (phase) => ({ ...options.env, TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: phase })
  let phaseA = options.phaseA
  if (phaseA !== undefined) {
    const refusal = isResumablePhaseA(phaseA)
    if (refusal !== null) throw new Error(`the saved Phase A cannot be resumed: ${refusal}`)
  } else {
    // The phase is stamped on each returned run here, whatever the run function returns.
    phaseA = { ...(await cold({ ...common, id: "phase-A", env: envOf("A") })), phase: "A" }
    await options.onPhaseA?.(phaseA)
  }
  const runs = [phaseA]
  if (runs[0].report?.config?.ignoreStatic !== true) return runs
  const targets = auditTargets(runs[0].report)
  for (const phase of ["B", "C"]) {
    if (targets[phase].length === 0) continue
    const seed = mergeReports(runs.map((run) => ({ report: run.report, include: includeOf(run) })))
    runs.push({ ...(await seeded(seed, targets[phase], { ...common, id: `phase-${phase}`, seedFrom: runs.map((run) => run.id), env: envOf(phase) })), phase })
  }
  return runs
}

// ---------------------------------------------------------------------------------------------------------------
// The timeout re-confirmation stage (D-15 decision 9, T-P2-98).

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Samples the 1-minute load (`sample`, default os.loadavg) until a sample is at most `limit` (LOAD_LIMIT), sleeping
 * `interval` ms (60 s) between samples, with no time limit (PROTOCOL §14: wait rather than start anyway). Returns every
 * sample, the last one at most `limit`.
 */
export async function waitForLoad({ limit = LOAD_LIMIT, sample = () => loadavg()[0], sleep = pause, interval = 60_000 } = {}) {
  const samples = []
  for (;;) {
    const load = sample()
    samples.push(load)
    if (load <= limit) return samples
    await sleep(interval)
  }
}

/**
 * The re-confirmation stage of an attestation: R = every time-based Timeout and every mutant killed only by known-flaky
 * tests in the merge of the evidence's runs (reconfirmTargets). When R is empty the evidence is returned unchanged.
 * Otherwise it waits for the load (waitForLoad), then re-runs R through the seeded primitive at the commit checked out
 * in `root` (which must be the evidence's commit), at full scope, seeded with the merge, with timeoutFactor x2 the runs'
 * one, and returns the evidence with that run appended (id RECONFIRM_RUN) and `reconfirmation: { run, loadLimit,
 * loadSamples, factor }`. verify judges the outcomes from the run's own report; nothing here is trusted by it.
 *
 * `options`: `root`, `configFile`, `env` (as for seededRerun), `flakyTests` (default FLAKY_TESTS), `sampleLoad`,
 * `sleep` and `interval` (as for waitForLoad), `seeded` (the seeded run function, default seededRerun; tests pass a
 * fake). The run records the re-confirmation stage as its phase and runs with TSL_STRYKER_PROFILE=audit and
 * TSL_STRYKER_PHASE=reconfirm, so with full activation (no `ignoreStatic`) whatever Phase A set (T-P2-100).
 */
export async function reconfirmTimeouts(evidence, options = {}) {
  const root = options.root ?? ROOT
  if (evidence.reconfirmation !== undefined) throw new Error("the evidence already holds a re-confirmation run")
  const runs = evidence.runs ?? []
  const merged = mergeReports(runs.map((run) => ({ report: run.report, include: includeOf(run) })))
  const { targets } = reconfirmTargets(merged, options.flakyTests ?? FLAKY_TESTS)
  if (targets.length === 0) return evidence
  const head = git(root, ["rev-parse", "HEAD"])
  if (head !== evidence.commit) throw new Error(`the re-confirmation runs at the checked-out commit, ${head}, which is not the evidence's commit ${evidence.commit}`)
  const base = baseTimeoutFactor(runs)
  if (base.error !== undefined) throw new Error(base.error)
  const loadSamples = await waitForLoad({ sample: options.sampleLoad, sleep: options.sleep, interval: options.interval })
  const rerun = await (options.seeded ?? seededRerun)(merged, targets, {
    root,
    configFile: options.configFile,
    // The re-confirmation is an attestation stage with full activation (no ignoreStatic), whatever Phase A set.
    // A scoped attestation re-runs over its own scope (D-16): the run's mutate must equal it.
    env: { ...options.env, ...(isObject(evidence.scope) ? { [SCOPE_ENV]: evidence.scope.name } : {}), TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: RECONFIRM_PHASE },
    id: RECONFIRM_RUN,
    seedFrom: runs.map((r) => r.id),
    timeoutFactor: base.factor * TIMEOUT_FACTOR_MULTIPLIER,
  })
  const run = { ...rerun, phase: RECONFIRM_PHASE }
  return { ...evidence, runs: [...runs, run], reconfirmation: { run: run.id, loadLimit: LOAD_LIMIT, loadSamples, factor: TIMEOUT_FACTOR_MULTIPLIER } }
}

/** An attestation: the re-confirmation stage, then publish (which refuses evidence verify refuses). */
export async function attest(evidence, options = {}) {
  return publish(await reconfirmTimeouts(evidence, options), options)
}

// ---------------------------------------------------------------------------------------------------------------
// The store: the orphan branch `mutation-ledger`.

const git = (root, args, input, env) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", input, env: env === undefined ? process.env : { ...process.env, ...env }, maxBuffer: 256 * 1024 * 1024 }).trim()
const gitBuffer = (root, args) => execFileSync("git", args, { cwd: root, maxBuffer: 256 * 1024 * 1024 })
const writeBlob = (root, data) => execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: root, input: data, encoding: "utf8" }).trim()

/** How many times a ledger write is rebuilt after losing a compare-and-swap to another writer (T-P2-156). */
export const LEDGER_CAS_ATTEMPTS = 5

/**
 * Moves `ref` to `next` only if it still points at `expected` (a full sha, or 40 zeros for "must not exist"): git's
 * compare-and-swap, so a concurrent ledger writer makes this throw instead of being overwritten.
 */
export function casUpdateRef(root, ref, next, expected) {
  git(root, ["update-ref", ref, next, expected])
}

/** The ledger branch's head commit, or null when there is no ledger. */
export function ledgerHead(root) {
  try {
    return git(root, ["rev-parse", "--verify", "--quiet", `${LEDGER_REF}^{commit}`])
  } catch {
    return null
  }
}

/**
 * The manifest of an accepted attestation (D-15 decision 6): commit, input hash, versions, concurrency, sampled load,
 * per-run mutate scope, the provenance chain, status counts, the timeout split, the timeout re-confirmation (the
 * re-run, its load samples, its factor and each mutant's outcome and why; null when none ran), the audit phase of every
 * run and every result (resultPhases, T-P2-100), both scores, the
 * sha256 of the gzipped report and evidence, and, for a scoped attestation (D-16), its scope `{ name, files }`.
 */
export function manifestOf(evidence, result, blobs, date) {
  return {
    format: MANIFEST_FORMAT,
    package: evidence.package,
    commit: evidence.commit,
    date,
    profile: evidence.profile,
    inputHash: evidence.inputHash,
    versions: evidence.versions,
    concurrency: evidence.runs.map((run) => ({ id: run.id, concurrency: run.report.config?.concurrency ?? null })),
    sampledLoad: evidence.sampledLoad ?? evidence.runs.map((run) => ({ id: run.id, load: run.sampledLoad ?? null })),
    // The package scope (D-16): recorded only by a scoped attestation (ATTESTED_SCOPE); a whole-package one has none.
    ...(evidence.scope === undefined ? {} : { scope: { name: evidence.scope.name, files: evidence.scope.files } }),
    scopes: evidence.runs.map((run) => ({ id: run.id, scope: run.scope })),
    provenance: evidence.runs.map((run) =>
      run.kind === "seeded" ? { id: run.id, kind: run.kind, seedFrom: run.seedFrom, targets: run.targets.length, executed: run.executed.length } : { id: run.id, kind: run.kind },
    ),
    verdict: result.verdict,
    score: { standard: result.score.standard, strict: result.score.strict, break: BREAK },
    statusCounts: result.score.counts,
    timeouts: result.score.timeouts,
    kills: result.score.kills,
    reconfirmation: result.reconfirmation ?? null,
    phases: resultPhases(evidence),
    reportSha256: blobs.reportSha256,
    evidenceSha256: blobs.evidenceSha256,
  }
}

/**
 * Publishes an attestation: verifies the evidence at its commit (refused evidence is never published), then writes
 * `attestations/<pkg>/<commit>/<inputHash>/{manifest.json, report.json.gz, evidence.json.gz}` as one commit on the
 * orphan branch `mutation-ledger`, creating the branch from an empty-tree root commit when it does not exist. Only git
 * plumbing on a private index: `main`, HEAD, the index and the working tree are untouched. The ref moves with a
 * compare-and-swap, so a concurrent writer fails instead of being overwritten. An attestation already on the ledger at
 * the same path is refused (evidence is immutable). A compare-and-swap lost to another ledger writer (the runner's job
 * spool, T-P2-156) rebuilds the commit on the new head, at most LEDGER_CAS_ATTEMPTS times; `options.beforeSwap(attempt)`
 * is called just before each swap (a test moves the ledger there). Also writes the local cache under CACHE_DIR.
 * Returns `{ ledgerCommit, dir, manifest }`.
 */
export function publish(evidence, options = {}) {
  const root = options.root ?? ROOT
  const result = verify(evidence, evidence?.commit, { root, readSource: options.readSource, fullScope: options.fullScope, flakyTests: options.flakyTests })
  if (result.verdict === "refused") throw new Error(`refused evidence is not published:\n  ${result.failures.join("\n  ")}`)
  // canonicalJson's bytes, written in chunks: the text of a large report exceeds V8's string limit (T-P4-25).
  const report = gzipSync(jsonBuffer(result.merged, { canonical: true }))
  const evidenceGz = gzipSync(jsonBuffer(evidence, { canonical: true }))
  const date = options.date ?? new Date().toISOString().slice(0, 10)
  const manifest = manifestOf(evidence, result, { reportSha256: sha256(report), evidenceSha256: sha256(evidenceGz) }, date)
  const dir = attestationDir(evidence.package, evidence.commit, evidence.inputHash)
  const files = { "manifest.json": Buffer.from(canonicalJson(manifest)), "report.json.gz": report, "evidence.json.gz": evidenceGz }

  const scratch = mkdtempSync(path.join(tmpdir(), "tsl-ledger-index-"))
  const env = { GIT_INDEX_FILE: path.join(scratch, "index") }
  try {
    let ledgerCommit
    // The runner's job spool (T-P2-156) writes the ledger from a second process: a compare-and-swap that lost to
    // another writer is rebuilt on the new head (at most LEDGER_CAS_ATTEMPTS times), so a day-long attestation is not
    // lost to a job record written at the same moment. A ref that did not move is a real failure, thrown at once.
    for (let attempt = 1; ; attempt++) {
      let parent = ledgerHead(root)
      try {
        if (parent === null) {
          const empty = git(root, ["mktree"], "")
          const created = git(root, ["commit-tree", empty, "-m", "mutation-ledger: created (D-15 evidence store, T-P2-96)"])
          casUpdateRef(root, LEDGER_REF, created, "0".repeat(40))
          parent = created
        }
        git(root, ["read-tree", parent], undefined, env)
        const existing = git(root, ["ls-files", "--", `${dir}/manifest.json`], undefined, env)
        if (existing !== "") throw new Error(`${LEDGER_BRANCH} already holds an attestation at ${dir}`)
        for (const [name, data] of Object.entries(files)) git(root, ["update-index", "--add", "--cacheinfo", `100644,${writeBlob(root, data)},${dir}/${name}`], undefined, env)
        const tree = git(root, ["write-tree"], undefined, env)
        const message = `attest ${evidence.package} at ${evidence.commit.slice(0, 12)}: ${result.verdict}, strict ${formatScore(result.score.strict)} %\n\ninput hash ${evidence.inputHash}`
        ledgerCommit = git(root, ["commit-tree", tree, "-p", parent, "-m", message])
        options.beforeSwap?.(attempt)
        casUpdateRef(root, LEDGER_REF, ledgerCommit, parent)
        break
      } catch (error) {
        if (attempt >= LEDGER_CAS_ATTEMPTS || ledgerHead(root) === parent) throw error
      }
    }
    const cache = path.join(root, CACHE_DIR, dir)
    mkdirSync(cache, { recursive: true })
    for (const [name, data] of Object.entries(files)) writeFileSync(path.join(cache, name), data)
    return { ledgerCommit, dir, manifest }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

/**
 * The latest attestation of each package on the ledger: the newest ledger commit that added its manifest. Returns a
 * Map package => `{ dir, ledgerCommit }`, empty when there is no ledger.
 */
export function latestAttestations(root) {
  const head = ledgerHead(root)
  const latest = new Map()
  if (head === null) return latest
  const log = git(root, ["log", "--format=commit %H", "--name-only", "--diff-filter=A", head, "--", "attestations/"])
  let ledgerCommit
  for (const line of log.split("\n")) {
    if (line.startsWith("commit ")) ledgerCommit = line.slice("commit ".length)
    const match = /^attestations\/([^/]+)\/([0-9a-f]{40})\/([0-9a-f]{64})\/manifest\.json$/.exec(line)
    if (match !== null && !latest.has(match[1])) latest.set(match[1], { dir: path.posix.dirname(line), ledgerCommit })
  }
  return latest
}

/**
 * Reads one attestation from the ledger by its directory and re-verifies it from the evidence (never from the
 * manifest's verdict). Integrity problems (a missing or unparsable file, a sha256 that is not the manifest's, a merged
 * report that is not the stored one) are `integrity` failures. Returns `{ manifest, result, integrity }`.
 */
export function readAttestation(root, dir, options = {}) {
  const integrity = []
  const blob = (name) => {
    try {
      return gitBuffer(root, ["show", `${LEDGER_REF}:${dir}/${name}`])
    } catch {
      integrity.push(`${dir}/${name} is missing from ${LEDGER_BRANCH}`)
      return null
    }
  }
  let manifest
  try {
    manifest = JSON.parse(blob("manifest.json")?.toString("utf8") ?? "null")
  } catch (error) {
    integrity.push(`${dir}/manifest.json does not parse (${error.message})`)
  }
  const report = blob("report.json.gz")
  const evidenceGz = blob("evidence.json.gz")
  if (manifest?.format !== MANIFEST_FORMAT) integrity.push(`${dir}/manifest.json is not a ${MANIFEST_FORMAT} manifest`)
  if (integrity.length > 0) return { manifest, result: null, integrity }
  if (sha256(report) !== manifest.reportSha256) integrity.push(`${dir}/report.json.gz does not hash to the manifest's reportSha256`)
  if (sha256(evidenceGz) !== manifest.evidenceSha256) integrity.push(`${dir}/evidence.json.gz does not hash to the manifest's evidenceSha256`)
  if (integrity.length > 0) return { manifest, result: null, integrity }
  const evidence = parseJson(gunzipSync(evidenceGz))
  if (evidence.package !== manifest.package || evidence.commit !== manifest.commit || evidence.inputHash !== manifest.inputHash) {
    integrity.push(`${dir}: the evidence's package, commit or input hash is not the manifest's`)
    return { manifest, result: null, integrity }
  }
  if (canonicalJson(manifest.scope ?? null) !== canonicalJson(evidence.scope === undefined ? null : { name: evidence.scope?.name, files: evidence.scope?.files })) {
    integrity.push(`${dir}: the manifest's scope is not the evidence's (D-16)`)
    return { manifest, result: null, integrity }
  }
  const result = verify(evidence, manifest.commit, { root, readSource: options.readSource, fullScope: options.fullScope, flakyTests: options.flakyTests })
  if (result.merged !== null && !sameJsonText(result.merged, gunzipSync(report), { canonical: true })) integrity.push(`${dir}/report.json.gz is not the merge of its evidence`)
  return { manifest, result, integrity }
}

// ---------------------------------------------------------------------------------------------------------------
// CLI.

const USAGE = "usage: node scripts/mutation-ledger.mjs verify <evidence.json> [--commit <sha>] [--root <dir>] | publish <evidence.json> [--root <dir>] | attest <evidence.json> [--root <dir>] | latest [--root <dir>]"

/**
 * The frames of an error's stack (the lines after its message), each ending in a newline; empty when it has none. A
 * failure is reported with them (T-P4-25: a message alone, "Invalid string length", did not name the failing call).
 */
export function stackFrames(error) {
  const stack = typeof error?.stack === "string" ? error.stack : ""
  const frames = stack.split("\n").filter((line) => /^\s+at /.test(line))
  return frames.map((line) => `${line}\n`).join("")
}

/** One line describing a verify result. */
export function describe(pkg, commit, result) {
  if (result.verdict === "refused") return `${pkg} at ${commit}: refused (${result.failures.length} failure(s)): ${result.failures.join(" | ")}`
  const { counts, standard, strict } = result.score
  return `${pkg} at ${commit}: ${result.verdict}, strict full-denominator ${formatScore(strict)} % (${counts.detected}/${counts.total}), standard ${formatScore(standard)} %`
}

export async function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  const [command, ...rest] = argv
  let root = ROOT
  let commit
  const positional = []
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--root") root = path.resolve(rest[++i] ?? "")
    else if (rest[i] === "--commit") commit = rest[++i]
    else positional.push(rest[i])
  }
  try {
    if ((command === "verify" || command === "publish" || command === "attest") && positional.length === 1) {
      const evidence = readJsonFile(path.resolve(positional[0]))
      if (command === "verify") {
        const at = commit ?? evidence.commit
        const result = verify(evidence, at, { root })
        io.stdout.write(`mutation-ledger: ${describe(evidence.package, at, result)}\n`)
        return result.verdict === "green" ? 0 : 1
      }
      const { ledgerCommit, dir, manifest } = command === "attest" ? await attest(evidence, { root }) : publish(evidence, { root })
      io.stdout.write(`mutation-ledger: published ${dir} (${manifest.verdict}) as ${LEDGER_BRANCH} ${ledgerCommit}\n`)
      return 0
    }
    if (command === "latest" && positional.length === 0) {
      const latest = latestAttestations(root)
      if (latest.size === 0) io.stdout.write("mutation-ledger: no attestation\n")
      for (const [pkg, { dir }] of latest) io.stdout.write(`mutation-ledger: ${pkg}: ${dir}\n`)
      return 0
    }
  } catch (error) {
    io.stderr.write(`mutation-ledger: ${error?.message ?? error}\n${stackFrames(error)}`)
    return 1
  }
  io.stderr.write(`${USAGE}\n`)
  return 2
}

const invoked = process.argv[1] !== undefined && path.resolve(process.argv[1]) === SELF
if (invoked && process.argv[2] === "--worker") {
  worker(process.argv[3], process.argv[4], process.argv[5], process.argv[6], process.argv[7]).then(
    () => process.exit(0),
    (error) => {
      console.error(`mutation-ledger worker: ${error.stack ?? error}`)
      process.exit(1)
    },
  )
} else if (invoked) {
  main(process.argv.slice(2)).then((status) => process.exit(status))
}
