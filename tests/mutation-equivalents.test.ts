/**
 * T-P2-109 (D-15 decision 10): the committed equivalence register `.plan/mutation-equivalents.json`, its loader and
 * validator (scripts/mutation-equivalents.mjs), and its wiring into fullDenominatorScore and step 65.
 *
 * This file starts git (a throwaway repository per test that needs history), so it is in SPAWNING_TESTS.
 */
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  MAX_EQUIVALENT_SHARE,
  REGISTER_PATH,
  applicable,
  applicableEntries,
  enclosingSource,
  entryKey,
  gitSource,
  main,
  pin,
  registerFailures,
  shareFailure,
  validateRegister,
} from "../scripts/mutation-equivalents.mjs"
import { canonicalJson, mutantKey } from "../scripts/mutation-enumerate.mjs"
import { formatScore, fullDenominatorScore, reportPath } from "../stryker.config.gate.mjs"
import { run as runStep } from "../scripts/check-steps/65-mutation.mjs"
import { outputOf } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

const REPO = path.resolve(import.meta.dirname, "..")
const roots: string[] = []
afterEach(() => {
  vi.unstubAllEnvs()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")
const git = (root: string, ...args: string[]): string =>
  outputOf("git", args, { cwd: root, env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" } }).trim()

/** A throwaway git repository; `commit` writes files (path → text) and returns the new commit's sha. */
function repository() {
  const root = mkdtempSync(path.join(tmpdir(), "mutation-equivalents-"))
  roots.push(root)
  git(root, "init", "-q", "-b", "main")
  const write = (files: Record<string, string>): void => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), text)
    }
  }
  const commit = (files: Record<string, string>): string => {
    write(files)
    git(root, "add", "-A")
    git(root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "c")
    return git(root, "rev-parse", "HEAD")
  }
  return { root, write, commit }
}

const FILE = "packages/translate/src/a.ts"
// Line 3, `x >= 0` (columns 10-16, 1-based, end exclusive as in Stryker's report) is inside `clamp`.
const SOURCE_V1 = ["export const K = 1", "export function clamp(x: number): number {", "  return x >= 0 ? x : 0", "}", "export const twice = (n: number) => n * 2", ""].join("\n")
const CLAMP_V1 = ["export function clamp(x: number): number {", "  return x >= 0 ? x : 0", "}"].join("\n")
// (The declaration with its modifiers.) The same function after an edit inside it (the mutant's location is unchanged).
const SOURCE_V2 = SOURCE_V1.replace("? x : 0", "? x : -0")
// An edit outside `clamp` only.
const SOURCE_V3 = SOURCE_V1.replace("n * 2", "n * 3")

const KEY = { file: FILE, mutator: "EqualityOperator", location: { start: { line: 3, column: 10 }, end: { line: 3, column: 16 } }, replacement: "x > 0" }
const keyString = mutantKey(FILE, { location: KEY.location, mutatorName: KEY.mutator, replacement: KEY.replacement })

const entryAt = (commit: string, hash = sha256(CLAMP_V1)) => ({ key: KEY, commit, enclosingSourceSha256: hash, reason: "x is 0 only where both branches return 0", reviewedBy: "reviewer-1" })

/** A report of `n` mutants of FILE: the first is KEY (Survived), the rest Killed at distinct positions. */
function reportWith(n: number, status = "Survived") {
  const mutants = [{ id: "0", mutatorName: KEY.mutator, replacement: KEY.replacement, location: KEY.location, status }]
  for (let i = 1; i < n; i++) mutants.push({ id: String(i), mutatorName: "BooleanLiteral", replacement: "false", location: { start: { line: 100 + i, column: 1 }, end: { line: 100 + i, column: 5 } }, status: "Killed" })
  return { schemaVersion: "1", thresholds: { high: 80, low: 60 }, files: { [FILE]: { language: "typescript", source: "", mutants } } }
}

describe("the equivalence register (T-P2-109, D-15 decision 10)", () => {
  it("is committed empty and canonical at landing, and validates", () => {
    const text = readFileSync(path.join(REPO, REGISTER_PATH), "utf8")
    expect(JSON.parse(text)).toEqual({ entries: [] })
    expect(text).toBe(canonicalJson({ entries: [] }))
    expect(registerFailures(REPO)).toEqual([])
  })

  it("keys an entry by its mutant key, as fullDenominatorScore and mutantKey spell it", () => {
    expect(entryKey(entryAt("a".repeat(40)))).toBe(keyString)
    expect(keyString).toBe('packages/translate/src/a.ts:3:10-3:16 EqualityOperator "x > 0"')
  })

  it("finds the enclosing function of a mutant by a TypeScript-AST parse and hashes its exact source text", () => {
    expect(enclosingSource(SOURCE_V1, KEY.location, FILE)).toBe(CLAMP_V1)
    // A mutant that is a whole function encloses in the next function out, or the file.
    const arrow = { start: { line: 5, column: 22 }, end: { line: 5, column: 42 } }
    expect(present(SOURCE_V1.split("\n")[4]).slice(21, 41)).toBe("(n: number) => n * 2")
    expect(enclosingSource(SOURCE_V1, arrow, FILE)).toBe(SOURCE_V1)
    // A module-level mutant has no enclosing function: the whole file is its unit, so any edit voids it.
    expect(enclosingSource(SOURCE_V1, { start: { line: 1, column: 18 }, end: { line: 1, column: 19 } }, FILE)).toBe(SOURCE_V1)
    // A location outside the file has no source.
    expect(enclosingSource(SOURCE_V1, { start: { line: 40, column: 1 }, end: { line: 40, column: 2 } }, FILE)).toBeNull()
    expect(enclosingSource(SOURCE_V1, { start: { line: 3, column: 10 }, end: { line: 3, column: 90 } }, FILE)).toBeNull()
  })

  it("an entry applies at C only while the enclosing function's source at C hashes to the pinned value", () => {
    const repo = repository()
    const c1 = repo.commit({ [FILE]: SOURCE_V1 })
    const c3 = repo.commit({ [FILE]: SOURCE_V3 })
    const c2 = repo.commit({ [FILE]: SOURCE_V2 })
    const entry = entryAt(c1)
    const read = gitSource(repo.root)
    expect(applicable(entry, c1, read)).toBe(true)
    // An edit outside the enclosing function keeps the entry.
    expect(applicable(entry, c3, read)).toBe(true)
    // A stale entry (the enclosing source changed) is void.
    expect(applicable(entry, c2, read)).toBe(false)
    // So is an entry whose file is gone at C.
    const c4 = repo.commit({ "packages/translate/src/b.ts": "export {}\n" })
    git(repo.root, "rm", "-q", FILE)
    git(repo.root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "rm")
    const c5 = git(repo.root, "rev-parse", "HEAD")
    expect(applicable(entry, c4, read)).toBe(false)
    expect(applicable(entry, c5, read)).toBe(false)
    expect(applicableEntries({ entries: [entry] }, c2, read)).toEqual({ applicable: [], void: [{ key: keyString, reason: `the enclosing source of ${FILE} at ${c2} no longer hashes to the pinned value` }] })
    expect(applicableEntries({ entries: [entry] }, c5, read).void).toEqual([{ key: keyString, reason: `${FILE} or the mutant's location does not exist at ${c5}` }])
    expect(applicableEntries({ entries: [entry] }, c3, read)).toEqual({ applicable: [entry], void: [] })
    // pin() computes the value an entry pins.
    expect(pin(read, c1, KEY)).toBe(sha256(CLAMP_V1))
    expect(pin(read, c5, KEY)).toBeNull()
  })

  it("validates the schema, refuses duplicate keys and a non-canonical file", () => {
    const good = entryAt("a".repeat(40))
    expect(validateRegister({ entries: [good] })).toEqual([])
    expect(validateRegister([])).toEqual(["the register is not an object with exactly one field, entries (an array)"])
    expect(validateRegister({ entries: [], extra: 1 })).toEqual(["the register is not an object with exactly one field, entries (an array)"])
    expect(validateRegister({ entries: [{ ...good, note: "x" }] })).toEqual([
      "entry 0 must have exactly the fields commit, enclosingSourceSha256, key, reason, reviewedBy",
    ])
    expect(validateRegister({ entries: [{ ...good, commit: "abc" }] })).toEqual(["entry 0: commit must be a full 40-hex commit sha"])
    expect(validateRegister({ entries: [{ ...good, enclosingSourceSha256: "x" }] })).toEqual(["entry 0: enclosingSourceSha256 must be 64 lowercase hex digits"])
    expect(validateRegister({ entries: [{ ...good, reason: "  " }] })).toEqual(["entry 0: reason must be a non-empty string"])
    expect(validateRegister({ entries: [{ ...good, reviewedBy: "" }] })).toEqual(["entry 0: reviewedBy must be a non-empty string"])
    expect(validateRegister({ entries: [{ ...good, key: { ...KEY, file: "scripts/a.mjs" } }] })).toEqual([
      "entry 0: key.file must be a TypeScript source of a package (packages/<pkg>/src/….ts)",
    ])
    expect(validateRegister({ entries: [{ ...good, key: { ...KEY, mutator: "" } }] })).toEqual(["entry 0: key.mutator must be a non-empty string"])
    expect(validateRegister({ entries: [{ ...good, key: { ...KEY, replacement: 1 } }] })).toEqual(["entry 0: key.replacement must be a string"])
    expect(validateRegister({ entries: [{ ...good, key: { ...KEY, location: { start: { line: 3, column: 0 }, end: KEY.location.end } } }] })).toEqual([
      "entry 0: key.location must be { start, end } with 1-based integer line and column, start before end",
    ])
    expect(validateRegister({ entries: [{ ...good, key: { ...KEY, location: { start: KEY.location.end, end: KEY.location.start } } }] })).toEqual([
      "entry 0: key.location must be { start, end } with 1-based integer line and column, start before end",
    ])
    expect(validateRegister({ entries: [{ ...good, key: { ...KEY, extra: 1 } }] })).toEqual(["entry 0: key must have exactly the fields file, location, mutator, replacement"])
    expect(validateRegister({ entries: [good, { ...good, reason: "again" }] })).toEqual([`entry 1 repeats the key of entry 0 (${keyString})`])
    // Canonical order: entries sorted by key.
    const later = { ...good, key: { ...KEY, replacement: "y" } }
    expect(validateRegister({ entries: [good, later] })).toEqual([])
    expect(validateRegister({ entries: [later, good] })).toEqual(["the entries are not in canonical order (sorted by mutant key)"])
  })

  it("registerFailures reads the committed file: missing, unparsable, non-canonical or wrongly pinned entries fail", () => {
    const repo = repository()
    const c1 = repo.commit({ [FILE]: SOURCE_V1 })
    expect(registerFailures(repo.root)).toEqual([`${REGISTER_PATH} is missing`])
    repo.write({ [REGISTER_PATH]: "{" })
    expect(registerFailures(repo.root)[0]).toMatch(new RegExp(`^${REGISTER_PATH.replaceAll(".", "\\.")} does not parse: `))
    repo.write({ [REGISTER_PATH]: JSON.stringify({ entries: [] }) })
    expect(registerFailures(repo.root)).toEqual([`${REGISTER_PATH} is not canonical JSON (sorted keys, two-space indent, trailing newline)`])
    repo.write({ [REGISTER_PATH]: canonicalJson({ entries: [entryAt(c1)] }) })
    expect(registerFailures(repo.root)).toEqual([])
    repo.write({ [REGISTER_PATH]: canonicalJson({ entries: [entryAt(c1, sha256("other"))] }) })
    expect(registerFailures(repo.root)).toEqual([`entry 0 (${keyString}) does not hash to its pinned value at its own commit ${c1}`])
    repo.write({ [REGISTER_PATH]: canonicalJson({ entries: [{ ...entryAt(c1), commit: "f".repeat(40) }] }) })
    expect(registerFailures(repo.root)).toEqual([`entry 0 (${keyString}) does not hash to its pinned value at its own commit ${"f".repeat(40)}`])
  })

  it("more than 2 % registered equivalents in a package fails with the §10 stop message", () => {
    expect(MAX_EQUIVALENT_SHARE).toBe(0.02)
    expect(shareFailure("translate", 2, 100)).toBeNull()
    expect(shareFailure("translate", 0, 0)).toBeNull()
    expect(shareFailure("translate", 3, 100)).toBe(
      "translate has 3 registered equivalent mutant(s) of 100 (3.00 %), above the 2 % limit (D-15 decision 10): STOP and escalate for an owner decision (PROTOCOL §10); do not add entries, and do not cite this score",
    )
  })
})

describe("the register in the scores (T-P2-109)", () => {
  it("a register entry is honoured: the mutant leaves the undetected count", () => {
    const entry = entryAt("a".repeat(40))
    const without = fullDenominatorScore(reportWith(10))
    const withEntry = fullDenominatorScore(reportWith(10), { register: [entry] })
    expect([without.counts.total, without.counts.detected, formatScore(without.strict)]).toEqual([10, 9, "90.00"])
    expect([withEntry.counts.total, withEntry.counts.equivalent, formatScore(withEntry.strict)]).toEqual([9, 1, "100.00"])
  })

  it("a handoff-only equivalent does not change the score: only the committed register is read", () => {
    const repo = repository()
    repo.commit({ [FILE]: SOURCE_V1, [REGISTER_PATH]: canonicalJson({ entries: [] }), "stryker.config.skip.json": JSON.stringify({ tsir: [], front: [], translate: [] }) })
    // A task file's handoff claims the mutant is equivalent.
    repo.write({ ".plan/phases/P2/tasks/T-P2-999-x.md": `### handoff\n- equivalent: ${keyString} (reason: x is 0 only where both branches return 0)\n` })
    const result = step(repo.root, reportWith(10))
    expect(result.out).toContain("mutation gate: translate score: standard 90.00 % (9/10), strict full-denominator 90.00 % (9/10); denominator: every mutant of the report")
    expect(result.status).toBe(0)
  })

  it("step 65 honours an applicable committed entry and ignores a stale one", () => {
    const repo = repository()
    const skip = JSON.stringify({ tsir: [], front: [], translate: [] })
    const c1 = repo.commit({ [FILE]: SOURCE_V1, "stryker.config.skip.json": skip })
    repo.commit({ [REGISTER_PATH]: canonicalJson({ entries: [entryAt(c1)] }) })
    // 60 mutants keep the one equivalent under 2 %.
    const honoured = step(repo.root, reportWith(60))
    expect(honoured.out).toContain(
      "mutation gate: translate score: standard 98.33 % (59/60), strict full-denominator 100.00 % (59/59); denominator: every mutant of the report, 1 registered equivalent (left out)",
    )
    expect(honoured.status).toBe(0)
    repo.commit({ [FILE]: SOURCE_V2 })
    const stale = step(repo.root, reportWith(60))
    expect(stale.out).toContain("mutation gate: translate score: standard 98.33 % (59/60), strict full-denominator 98.33 % (59/60); denominator: every mutant of the report")
    expect(stale.out).toContain(`mutation gate: translate: register entry ${keyString} is void (the enclosing source of ${FILE} at ${git(repo.root, "rev-parse", "HEAD")} no longer hashes to the pinned value); counted undetected`)
    // The void entry is reported once, under its own package only.
    expect(stale.out.filter((line) => line.includes(" is void "))).toHaveLength(1)
    expect(stale.status).toBe(0)
  })

  it("step 65 stops a whole-package run whose registered equivalents exceed 2 % (§10)", () => {
    const repo = repository()
    const c1 = repo.commit({ [FILE]: SOURCE_V1, "stryker.config.skip.json": JSON.stringify({ tsir: [], front: [], translate: [] }) })
    repo.commit({ [REGISTER_PATH]: canonicalJson({ entries: [entryAt(c1)] }) })
    const result = step(repo.root, reportWith(10))
    expect(result.err).toContain(
      "mutation gate: translate has 1 registered equivalent mutant(s) of 10 (10.00 %), above the 2 % limit (D-15 decision 10): STOP and escalate for an owner decision (PROTOCOL §10); do not add entries, and do not cite this score",
    )
    expect(result.status).toBe(1)
  })

  it("a PR run scores part of a package, so it honours the entry without the per-package 2 % stop", () => {
    const repo = repository()
    const c1 = repo.commit({ [FILE]: SOURCE_V1, "stryker.config.skip.json": JSON.stringify({ tsir: [], front: [], translate: [] }) })
    repo.commit({ [REGISTER_PATH]: canonicalJson({ entries: [entryAt(c1)] }) })
    git(repo.root, "switch", "-q", "-c", "topic")
    repo.commit({ [FILE]: SOURCE_V3 })
    vi.stubEnv("TSL_MUTATION_BASE", "main")
    const result = step(repo.root, reportWith(10), "pr")
    expect(result.out).toContain("mutation gate: translate (1 changed source(s)) exit 0")
    expect(result.out).toContain(
      "mutation gate: translate score: standard 90.00 % (9/10), strict full-denominator 100.00 % (9/9); denominator: every mutant of the report, 1 registered equivalent (left out)",
    )
    expect(result.err).toEqual([])
    expect(result.status).toBe(0)
  })

  it("step 65's consistency mode fails on an invalid register", () => {
    const repo = repository()
    repo.commit({ "stryker.config.skip.json": JSON.stringify({ tsir: [], front: [], translate: [] }), [REGISTER_PATH]: canonicalJson({ entries: [{ bad: 1 }] }) })
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    try {
      expect(runStep({ root: repo.root })).toBe(1)
      expect(error.mock.calls.map((c) => String(c[0]))).toEqual([
        "mutation gate: equivalence register: entry 0 must have exactly the fields commit, enclosingSourceSha256, key, reason, reviewedBy",
      ])
    } finally {
      error.mockRestore()
      log.mockRestore()
    }
  })
})

describe("the CLI (T-P2-109)", () => {
  it("--check validates the register; --pin prints the hash an entry pins at a commit", () => {
    const repo = repository()
    const c1 = repo.commit({ [FILE]: SOURCE_V1, [REGISTER_PATH]: canonicalJson({ entries: [] }) })
    const out: string[] = []
    const err: string[] = []
    const io = { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => err.push(s) } }
    expect(main(["--check", "--root", repo.root], io)).toBe(0)
    expect(out).toEqual([`${REGISTER_PATH}: 0 entries, valid\n`])
    out.length = 0
    expect(main(["--pin", JSON.stringify(KEY), "--commit", c1, "--root", repo.root], io)).toBe(0)
    expect(out).toEqual([`${sha256(CLAMP_V1)}\n`])
    expect(main(["--pin", JSON.stringify({ ...KEY, location: { start: { line: 90, column: 1 }, end: { line: 90, column: 2 } } }), "--commit", c1, "--root", repo.root], io)).toBe(1)
    expect(err.at(-1)).toBe(`mutation-equivalents: ${FILE} or the mutant's location does not exist at ${c1}\n`)
    repo.write({ [REGISTER_PATH]: "[]" })
    expect(main(["--check", "--root", repo.root], io)).toBe(1)
    expect(main(["--bogus"], io)).toBe(2)
  })
})

/** Step 65 in nightly mode over `root`, with a fake run that writes `report` for translate (and all-Killed elsewhere). */
function step(root: string, report: unknown, mode = "nightly") {
  vi.stubEnv("TSL_MUTATION", mode)
  vi.stubEnv("TSL_MUTATION_PLAN", "")
  // T-P4-22: the scored modes refuse on the ci profile (no mutation testing on CI); this drives the scoring logic over
  // a fake run's saved report and starts no Stryker, so it pins the local profile and runs on CI too.
  vi.stubEnv("TSL_CHECK_PROFILE", "local")
  const killed = { schemaVersion: "1", thresholds: { high: 80, low: 60 }, files: { "packages/x/src/k.ts": { language: "typescript", source: "", mutants: [{ id: "k", mutatorName: "BooleanLiteral", replacement: "false", location: { start: { line: 1, column: 1 }, end: { line: 1, column: 5 } }, status: "Killed" }] } } }
  const log = vi.spyOn(console, "log").mockImplementation(() => {})
  const error = vi.spyOn(console, "error").mockImplementation(() => {})
  try {
    const status = runStep({
      root,
      runStryker: (pkg: string, _files: unknown, at: string) => {
        mkdirSync(path.dirname(path.join(at, reportPath(pkg))), { recursive: true })
        writeFileSync(path.join(at, reportPath(pkg)), JSON.stringify(pkg === "translate" ? report : killed))
        return 0
      },
    })
    return { status, out: log.mock.calls.map((c) => String(c[0])), err: error.mock.calls.map((c) => String(c[0])) }
  } finally {
    log.mockRestore()
    error.mockRestore()
  }
}
