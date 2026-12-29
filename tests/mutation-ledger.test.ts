/**
 * T-P2-96 (D-15 decisions 2 to 6): the mutation ledger, scripts/mutation-ledger.mjs: merge-by-key, the same-commit
 * seeded re-run primitive, the verifier (one refusing test per clause), publishing to the orphan branch
 * `mutation-ledger`, and check-step 66.
 *
 * The evidence is real: beforeAll copies tests/fixtures/mutation-ledger/repo (one package, `demo`, of one file) into a
 * throwaway git repository and runs Stryker on it (cold, seeded, line-range shards, and a narrowed incremental run
 * that carries a stale result over), about 2 s a run. In SPAWNING_TESTS: it starts git and Stryker workers.
 */
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
  CACHE_DIR,
  EVIDENCE_FORMAT,
  LEDGER_BRANCH,
  LEDGER_REF,
  MANIFEST_FORMAT,
  MAX_STRING,
  NON_INPUT_PATHS,
  VERIFY_CLAUSES,
  attestationDir,
  auditRuns,
  auditTargets,
  casUpdateRef,
  coldRun,
  compactTestIds,
  emitJson,
  executedOf,
  inputHash,
  isInputPath,
  isResumablePhaseA,
  isSeedWriteOverflow,
  jsonBuffer,
  latestAttestations,
  main,
  mergeReports,
  normalizeReport,
  parseJson,
  parseLargeJson,
  parseScope,
  publish,
  readAttestation,
  readJsonFile,
  reportKeys,
  resultFingerprint,
  runStryker,
  sameJsonText,
  scopeIncludes,
  seededRerun,
  stackFrames,
  testKey,
  SCOPE_ENV,
  coldOptions,
  reconfirmTimeouts,
  scopeMutate,
  seededOptions,
  verify,
  withoutTargets,
  workerEnv,
  writeJsonFile,
  writeSeedFile,
} from "../scripts/mutation-ledger.mjs"
import { attestationLine, run as runStep } from "../scripts/check-steps/66-mutation-attestation.mjs"
import { present } from "./support/present.ts"
import { canonicalJson } from "../scripts/mutation-enumerate.mjs"
import { REGISTER_PATH, gitSource, pin } from "../scripts/mutation-equivalents.mjs"
import { STATIC_REASON, fullMutateScope } from "../stryker.config.gate.mjs"
import { outputOf } from "./support/run-command.mjs"

const REPO = path.resolve(import.meta.dirname, "..")
const FIXTURE = path.join(REPO, "tests/fixtures/mutation-ledger/repo")
const FILE = "packages/demo/src/calc.ts"
const TEST_FILE = "packages/demo/test/calc.spec.ts"
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "advice.detachedHead", GIT_CONFIG_VALUE_0: "false" }

type Json = any
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value))
const git = (root: string, ...args: string[]): string => outputOf("git", args, { cwd: root, env: GIT_ENV }).trim()

/** A throwaway git repository holding the fixture, with node_modules linked in (Stryker and vitest resolve from it). */
function fixtureRepo(): string {
  const root = mkdtempSync(path.join(tmpdir(), "tsl-ledger-test-"))
  cpSync(FIXTURE, root, { recursive: true })
  symlinkSync(path.join(REPO, "node_modules"), path.join(root, "node_modules"))
  writeFileSync(path.join(root, ".gitignore"), "node_modules\n.reports/\n")
  git(root, "init", "-q", "-b", "main")
  git(root, "config", "user.name", "t")
  git(root, "config", "user.email", "t@t")
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", "fixture")
  return root
}

const commitAll = (root: string, message: string): string => {
  git(root, "add", "-A")
  git(root, "commit", "-q", "-m", message)
  return git(root, "rev-parse", "HEAD")
}

/**
 * A commit on top of `base` that writes `files` (content, or { content, mode }), made with plumbing and a private
 * index, so the working tree, the index and every ref stay as they are.
 */
function commitOnto(root: string, base: string, files: Record<string, string | { content: string; mode: string }>): string {
  const index = path.join(mkdtempSync(path.join(tmpdir(), "tsl-ledger-index-")), "index")
  const env = { ...GIT_ENV, GIT_INDEX_FILE: index }
  const run = (args: string[], input?: string) => outputOf("git", args, { cwd: root, env, input }).trim()
  try {
    run(["read-tree", base])
    for (const [file, spec] of Object.entries(files)) {
      const { content, mode } = typeof spec === "string" ? { content: spec, mode: "100644" } : spec
      const blob = run(["hash-object", "-w", "--stdin"], content)
      run(["update-index", "--add", "--cacheinfo", `${mode},${blob},${file}`])
    }
    const tree = run(["write-tree"])
    return run(["commit-tree", tree, "-p", base, "-m", "probe"])
  } finally {
    rmSync(path.dirname(index), { recursive: true, force: true })
  }
}

const enumerationOf = (keys: string[]) => ({ format: "tsl-mutation-plan/1", package: "demo", files: { [FILE]: { mutants: keys.map((key) => ({ key })) } } })

let root: string
let C1: string // the fixture
let C2: string // + a register entry for one survivor
let C3: string // tests removed: red
let cold: Json
let seeded: Json
let R: string[]
let shards: Json[]
let staleNarrow: Json
let staleKey: string
let coldC3: Json
let keys: string[]
let survivors: string[]
let versions: { stryker: string; node: string }

const NARROW = { configFile: "stryker.config.narrow.mjs" }

beforeAll(async () => {
  root = fixtureRepo()
  C1 = git(root, "rev-parse", "HEAD")
  cold = await coldRun({ root, id: "cold" })
  keys = reportKeys(cold.report).sort()
  survivors = [...normalizeReport(cold.report).mutants].filter(([, { mutant }]) => mutant.status === "Survived").map(([key]) => key)
  versions = { stryker: cold.report.framework.version, node: process.version }
  // R: the clamp body and the first condition.
  R = keys.filter((key) => key.includes("BlockStatement") || key.includes(":3:7-3:18 ConditionalExpression")).slice(0, 2)
  seeded = await seededRerun(cold.report, R, { root, id: "seeded", seedFrom: ["cold"] })
  // Two line-range shards cut at line 4/5: the clamp body (2:73-6:2) lies in neither.
  shards = [
    await coldRun({ root, id: "shard-a", ...NARROW, env: { DEMO_MUTATE: `${FILE}:2-4` } }),
    await coldRun({ root, id: "shard-b", ...NARROW, env: { DEMO_MUTATE: `${FILE}:5-10` } }),
  ]
  shards[0].scope = [`${FILE}:2-4`]
  shards[1].scope = [`${FILE}:5-10`]
  // A narrowed incremental run seeded with a stale baseline in which a survivor of line 3 was Killed.
  staleKey = survivors.find((key) => key.startsWith(`${FILE}:3:`)) as string
  const stale = clone(cold.report)
  for (const mutant of stale.files[FILE].mutants) {
    if (mutant.status === "Survived" && mutant.location.start.line === 3) Object.assign(mutant, { status: "Killed", statusReason: "stale", killedBy: [stale.testFiles[TEST_FILE].tests[0].id] })
  }
  staleNarrow = await seededRerun(stale, [], { root, id: "narrow", seedFrom: ["shard-810"], ...NARROW, env: { DEMO_MUTATE: `${FILE}:8-10` } })

  // C2: a register entry (pinned at C1) for the survivor of line 3.
  const { line, column, endLine, endColumn, mutator, replacement } = present(/^(?<line>\d+):(?<column>\d+)-(?<endLine>\d+):(?<endColumn>\d+) (?<mutator>\w+) (?<replacement>.*)$/s.exec(staleKey.slice(FILE.length + 1))?.groups)
  const key = { file: FILE, location: { start: { line: Number(line), column: Number(column) }, end: { line: Number(endLine), column: Number(endColumn) } }, mutator: present(mutator), replacement: JSON.parse(present(replacement)) }
  const entry = { commit: C1, enclosingSourceSha256: pin(gitSource(root), C1, key), key, reason: "x < low and x <= low agree on every tested input", reviewedBy: "test" }
  mkdirSync(path.join(root, ".plan"), { recursive: true })
  writeFileSync(path.join(root, REGISTER_PATH), canonicalJson({ entries: [entry] }))
  C2 = commitAll(root, "register")

  // C3: most tests removed, so most mutants survive.
  writeFileSync(
    path.join(root, TEST_FILE),
    'import { expect, it } from "vitest"\nimport { clamp } from "../src/calc.ts"\n\nit("raises a value below the range", () => expect(clamp(-5, 0, 10)).toBe(0))\n',
  )
  C3 = commitAll(root, "fewer tests")
  coldC3 = await coldRun({ root, id: "cold" })
  git(root, "checkout", "-q", C1)
}, 180_000)

afterAll(() => {
  if (root !== undefined) rmSync(root, { recursive: true, force: true })
})

/** Evidence of the fixture at `commit` from `runs`. */
function evidenceOf(commit: string, runs: Json[], extra: Record<string, unknown> = {}): Json {
  return clone({ format: EVIDENCE_FORMAT, package: "demo", commit, profile: "audit", versions, inputHash: inputHash(root, commit, "demo", versions), enumeration: enumerationOf(keys), runs, ...extra })
}

const failuresOf = (evidence: Json, commit = evidence.commit) => verify(evidence, commit, { root }).failures

describe("merge by key (D-15 decision 3)", () => {
  it("keys tests as Stryker's differ does and rewrites killedBy/coveredBy to test keys", () => {
    expect(testKey("t.ts", { name: "a > b", location: { start: { line: 5, column: 3 } } })).toBe("t.ts@5:3\na > b")
    expect(testKey("t.ts", { name: "x" })).toBe("t.ts@0:0\nx")
    const { mutants, tests } = normalizeReport(cold.report)
    expect(mutants.size).toBe(keys.length)
    for (const { mutant } of mutants.values()) for (const id of [...(mutant.killedBy ?? []), ...(mutant.coveredBy ?? [])]) expect(tests.has(id)).toBe(true)
  })

  it("merges by key, a later report winning, into a report with key ids; withoutTargets drops R", () => {
    const later = clone(cold.report)
    later.files[FILE].mutants[0].status = "Survived"
    const merged = mergeReports([cold.report, later])
    const first = later.files[FILE].mutants[0]
    const firstKey = reportKeys({ files: { [FILE]: { mutants: [first] } } })[0]
    const entry = normalizeReport(merged).mutants.get(firstKey)
    expect(entry?.mutant.status).toBe("Survived")
    expect(entry?.mutant.id).toBe(firstKey)
    expect(reportKeys(merged).sort()).toEqual(keys)
    expect(present(merged.files[FILE]).source).toBe(cold.report.files[FILE].source)
    expect(reportKeys(withoutTargets(merged, R)).sort()).toEqual(keys.filter((key) => !R.includes(key)))
    expect(() => normalizeReport({ files: { [FILE]: { mutants: [first, first] } } })).toThrow(/twice/)
  })

  it("an include drops the mutants outside a recorded shard before the merge", () => {
    const scope = parseScope([`${FILE}:8-10`])
    const merged = mergeReports([{ report: cold.report, include: (file: string, mutant: Json) => scopeIncludes(scope, file, mutant) }])
    expect(reportKeys(merged).length).toBeGreaterThan(0)
    for (const key of reportKeys(merged)) expect(Number(key.slice(FILE.length + 1).split(":")[0])).toBeGreaterThanOrEqual(8)
  })

  it("parses only exact shard scopes, with Stryker's whole-node inclusion", () => {
    expect(parseScope([FILE, `${FILE}:2-4`])).toEqual([
      { file: FILE, start: 1, end: Number.POSITIVE_INFINITY },
      { file: FILE, start: 2, end: 4 },
    ])
    for (const bad of [["packages/demo/src/**/*.ts"], [`!${FILE}`], [`${FILE}:2:1-4:3`], [`${FILE}:4-2`], [`${FILE}:0-2`], [], "x", [""]]) expect(() => parseScope(bad)).toThrow()
    const scope = parseScope([`${FILE}:2-4`])
    expect(scopeIncludes(scope, FILE, { location: { start: { line: 2, column: 1 }, end: { line: 4, column: 9 } } })).toBe(true)
    expect(scopeIncludes(scope, FILE, { location: { start: { line: 2, column: 73 }, end: { line: 6, column: 2 } } })).toBe(false)
    expect(scopeIncludes(scope, FILE, { location: { start: { line: 1, column: 1 }, end: { line: 3, column: 2 } } })).toBe(false)
    expect(scopeIncludes(scope, "other.ts", { location: { start: { line: 3, column: 1 }, end: { line: 3, column: 2 } } })).toBe(false)
  })
})

describe("the same-commit seeded re-run primitive (D-15 decision 4)", () => {
  it("executes all of R, may execute more, and leaves every other result byte-identical to the seed or recorded as executed", () => {
    expect(seeded.kind).toBe("seeded")
    expect(seeded.scope).toBe("full")
    expect(seeded.dryRun).toBe("green")
    expect(seeded.report.config.incremental).toBe(true)
    expect(seeded.report.config.mutate).toEqual(fullMutateScope("demo"))
    expect(R).toHaveLength(2)
    for (const key of R) expect(seeded.executed).toContain(key)
    expect(reportKeys(seeded.report).sort()).toEqual(keys)
    const seed = normalizeReport(withoutTargets(cold.report, R)).mutants
    const own = normalizeReport(seeded.report).mutants
    for (const [key, { mutant }] of own) {
      if (seeded.executed.includes(key)) continue
      expect(resultFingerprint(mutant)).toBe(resultFingerprint(seed.get(key)?.mutant))
    }
    // The superset guarantee, not exactness: the verifier accepts any executed set that contains R.
    expect(verify(evidenceOf(C1, [cold, seeded]), C1, { root }).verdict).toBe("green")
  })

  it("counts a planned Run, or an early result the seed did not hold, as executed; a reused early result is not", () => {
    const plans = [
      { key: "a", plan: "Run" },
      { key: "b", plan: "EarlyResult" },
      { key: "c", plan: "EarlyResult" },
    ]
    expect(executedOf(plans, ["a", "b"])).toEqual(["a", "c"])
  })

  it("the worker environment drops any mutate narrowing and incremental switch, so the run is full-scope", () => {
    expect(workerEnv({ A: "1", TSL_STRYKER_MUTATE: "x.ts:1-2", TSL_STRYKER_INCREMENTAL: "1" }, { TSL_STRYKER_PACKAGE: "tsir", TSL_STRYKER_MUTATE: "y" })).toEqual({ A: "1", TSL_STRYKER_PACKAGE: "tsir" })
  })

  it("a narrowed incremental run carries a stale out-of-scope result over at its current location and source", () => {
    expect(staleNarrow.report.config.mutate).toEqual([`${FILE}:8-10`])
    const carried = normalizeReport(staleNarrow.report).mutants.get(staleKey)
    expect(carried?.mutant.status).toBe("Killed")
    expect(carried?.mutant.statusReason).toBe("stale")
    expect(staleNarrow.report.files[FILE].source).toBe(cold.report.files[FILE].source)
  })
})

describe("verify(evidence, C) (D-15 decision 5)", () => {
  it("accepts the cold run at C, and the cold run plus the seeded run, as green; reports the strict score", () => {
    for (const runs of [[cold], [cold, seeded]]) {
      const result = verify(evidenceOf(C1, runs), C1, { root })
      expect(result.failures).toEqual([])
      expect(result.verdict).toBe("green")
      expect(present(result.score).counts.total).toBe(keys.length)
      expect(present(result.score).strict).toBeCloseTo(((keys.length - survivors.length) / keys.length) * 100)
    }
  })

  it("is red, not refused, below 80", () => {
    const enumeration = enumerationOf(reportKeys(coldC3.report).sort())
    const result = verify(evidenceOf(C3, [coldC3], { enumeration }), C3, { root })
    expect(result.failures).toEqual([])
    expect(result.verdict).toBe("red")
    expect(present(result.score).strict).toBeLessThan(80)
  })

  it("format: refuses anything but evidence of C", () => {
    expect(failuresOf({ format: "x" }, C1)).toEqual([`format: the evidence is not ${EVIDENCE_FORMAT}`])
    expect(failuresOf(evidenceOf(C1, [cold]), C2)[0]).toMatch(/^format: the evidence is of commit/)
    expect(failuresOf(evidenceOf(C1, [cold]), "HEAD")[0]).toMatch(/^format: the commit to verify at must be a full sha/)
    expect(failuresOf(evidenceOf(C1, []))[0]).toMatch(/^format: runs must be a non-empty array/)
    expect(failuresOf(evidenceOf(C1, [cold, cold]))[0]).toMatch(/^format: every run needs a unique/)
  })

  it("source: refuses a report source or test file that is not byte-equal to git show C:<path>", () => {
    const edited = evidenceOf(C1, [cold])
    edited.runs[0].report.files[FILE].source += "\n"
    expect(failuresOf(edited)).toEqual([`source: run cold: ${FILE} differs from git show ${C1}:${FILE}`])
    const test = evidenceOf(C1, [cold])
    test.runs[0].report.testFiles[TEST_FILE].source = "// other\n"
    expect(failuresOf(test)).toEqual([`source: run cold: test file ${TEST_FILE} differs from git show ${C1}:${TEST_FILE}`])
    // The tests of C3 against C1.
    expect(failuresOf(evidenceOf(C1, [coldC3])).some((failure) => failure.startsWith(`source: run cold: test file ${TEST_FILE} differs`))).toBe(true)
    const anonymous = evidenceOf(C1, [cold])
    anonymous.runs[0].report.testFiles = { "": anonymous.runs[0].report.testFiles[TEST_FILE] }
    expect(failuresOf(anonymous)[0]).toMatch(/^source: run cold: the report has tests without a test file/)
    const absent = evidenceOf(C1, [cold])
    absent.runs[0].report.files["packages/demo/src/gone.ts"] = { source: "", mutants: [] }
    expect(failuresOf(absent)[0]).toMatch(/^source: run cold: packages\/demo\/src\/gone.ts does not exist at/)
  })

  it("source: refuses a test id that names no test of the report, and Killed mutants without any test", () => {
    // testFiles removed: no test byte would be compared, and every killedBy/coveredBy id dangles.
    const stripped = evidenceOf(C1, [cold])
    stripped.runs[0].report.testFiles = {}
    const failures = failuresOf(stripped)
    expect(failures.some((failure) => /^source: run cold: \d+ test id\(s\) in killedBy\/coveredBy name no test of the report's testFiles/.test(failure))).toBe(true)
    expect(failures.some((failure) => /^source: run cold: \d+ mutant\(s\) are Killed but the report carries no tests/.test(failure))).toBe(true)
    // One dangling id in an otherwise complete report.
    const dangling = evidenceOf(C1, [cold])
    const killed = dangling.runs[0].report.files[FILE].mutants.find((mutant: Json) => mutant.status === "Killed")
    killed.killedBy = [...killed.killedBy, "no-such-test"]
    expect(failuresOf(dangling)).toEqual([`source: run cold: 1 test id(s) in killedBy/coveredBy name no test of the report's testFiles, so those tests cannot be compared with ${C1}: no-such-test`])
    const covered = evidenceOf(C1, [cold])
    const any = covered.runs[0].report.files[FILE].mutants.find((mutant: Json) => Array.isArray(mutant.coveredBy))
    any.coveredBy = [...any.coveredBy, "ghost"]
    expect(failuresOf(covered)).toEqual([`source: run cold: 1 test id(s) in killedBy/coveredBy name no test of the report's testFiles, so those tests cannot be compared with ${C1}: ghost`])
    // Killed mutants whose killedBy is dropped, with the tests removed too.
    const bare = evidenceOf(C1, [cold])
    bare.runs[0].report.testFiles = {}
    for (const mutant of bare.runs[0].report.files[FILE].mutants) {
      delete mutant.killedBy
      delete mutant.coveredBy
    }
    expect(failuresOf(bare)[0]).toMatch(/^source: run cold: \d+ mutant\(s\) are Killed but the report carries no tests/)
  })

  it("scope: rejects a carried-over stale Killed mutant from a narrowed seeded run", () => {
    const shard810 = { ...shards[1], id: "shard-810", scope: [`${FILE}:5-10`] }
    // Recorded as full scope: the report's own config.mutate says otherwise.
    const claimedFull = evidenceOf(C1, [shard810, { ...staleNarrow, scope: "full" }])
    expect(failuresOf(claimedFull)).toEqual([
      `scope: run narrow is recorded full-scope but mutated ${JSON.stringify([`${FILE}:8-10`])}, not the full scope ${JSON.stringify(fullMutateScope("demo"))}`,
    ])
    // Recorded with its exact shard scope: the stale result outside it is dropped before the merge, so the key set is
    // incomplete (every mutant not wholly inside lines 5-10, the stale one among them, is missing).
    const recorded = evidenceOf(C1, [shard810, { ...staleNarrow, scope: [`${FILE}:8-10`] }])
    const result = verify(recorded, C1, { root })
    const outside = keys.filter((key) => {
      const lines = present(/^(\d+):\d+-(\d+):\d+ /.exec(key.slice(FILE.length + 1)))
      return Number(lines[1]) < 5 || Number(lines[2]) > 10
    })
    expect(outside).toContain(staleKey)
    expect(result.verdict).toBe("refused")
    expect(result.failures).toHaveLength(1)
    expect(result.failures[0]).toMatch(new RegExp(`^enumeration: ${outside.length} enumerated mutant\\(s\\) are missing from the merged report`))
    // A scope that is not exact, or that is not the run's real mutate, is refused.
    expect(failuresOf(evidenceOf(C1, [{ ...cold, scope: ["packages/demo/src/**/*.ts"] }]))[0]).toMatch(/^scope: run cold: the scope is neither "full" nor a recorded exact shard scope/)
    expect(failuresOf(evidenceOf(C1, [{ ...cold, scope: [FILE] }]))[0]).toMatch(/^scope: run cold: the recorded shard scope .* is not the run's real mutate/)
    const noConfig = evidenceOf(C1, [cold])
    delete noConfig.runs[0].report.config
    expect(failuresOf(noConfig)[0]).toMatch(/^scope: run cold: the report records no config.mutate/)
    const noMutate = evidenceOf(C1, [cold])
    delete noMutate.runs[0].report.config.mutate
    expect(failuresOf(noMutate)[0]).toMatch(/^scope: run cold: the report records no config.mutate/)
  })

  it("enumeration: rejects a report missing a cut-spanning mutant (key set ≠ enumeration)", () => {
    const sliced = evidenceOf(C1, shards)
    const result = verify(sliced, C1, { root })
    expect(result.verdict).toBe("refused")
    const body = keys.find((key) => key.startsWith(`${FILE}:2:73-6:2 BlockStatement`)) as string
    expect(body).toBeDefined()
    expect(result.failures).toEqual([`enumeration: 1 enumerated mutant(s) are missing from the merged report: ${body}`])
    // The shards plus a run that holds the cut-spanning mutant complete the key set.
    expect(verify(evidenceOf(C1, [...shards, cold]), C1, { root }).verdict).toBe("green")
    const extra = evidenceOf(C1, [cold], { enumeration: enumerationOf(keys.filter((key) => key !== body)) })
    expect(failuresOf(extra)).toEqual([`enumeration: 1 merged mutant(s) are not in the enumeration at ${C1}: ${body}`])
    expect(failuresOf(evidenceOf(C1, [cold], { enumeration: { ...enumerationOf(keys), package: "tsir" } }))).toEqual(['enumeration: the enumeration is of package "tsir", not "demo"'])
    expect(failuresOf(evidenceOf(C1, [cold], { enumeration: { files: {} } }))).toEqual(["enumeration: the enumeration is not a tsl-mutation-plan/1 plan"])
    expect(failuresOf(evidenceOf(C1, [cold], { enumeration: enumerationOf([...keys, present(keys[0])]) }))[0]).toMatch(/^enumeration: the enumeration lists mutant .* twice/)
  })

  it("kind: a cold run is not incremental; a seeded run is incremental and names its seed, R and what it executed", () => {
    expect(failuresOf(evidenceOf(C1, [cold, { ...seeded, kind: "cold" }]))).toEqual(["kind: run seeded is recorded cold but ran incrementally (config.incremental)"])
    expect(failuresOf(evidenceOf(C1, [{ ...cold, kind: "seeded", seedFrom: ["x"], targets: [], executed: [] }]))).toEqual([
      "kind: run cold is recorded seeded but did not run incrementally",
      "kind: run cold: seedFrom must name earlier runs",
    ])
    expect(failuresOf(evidenceOf(C1, [seeded, cold]))).toEqual(["kind: run seeded: seedFrom must name earlier runs"])
    expect(failuresOf(evidenceOf(C1, [cold, { ...seeded, executed: undefined }]))).toEqual(["kind: run seeded: a seeded run records its targets (R) and the mutants it executed"])
    expect(failuresOf(evidenceOf(C1, [{ ...cold, kind: "warm" }]))).toEqual(['kind: run cold: kind must be "cold" or "seeded"; got "warm"'])
  })

  it("dry-run: refuses a run whose dry run is not recorded green", () => {
    expect(failuresOf(evidenceOf(C1, [{ ...cold, dryRun: "not green (error)" }]))).toEqual(["dry-run: run cold: the dry run is not recorded green"])
  })

  it("superset: every mutant of R executed; every other mutant byte-identical to the seed or recorded as executed", () => {
    const missed = evidenceOf(C1, [cold, { ...seeded, executed: seeded.executed.filter((key: string) => key !== R[0]) }])
    expect(failuresOf(missed)).toEqual([`superset: run seeded: 1 mutant(s) of R were not executed: ${R[0]}`])
    const drift = evidenceOf(C1, [cold, seeded])
    const other = drift.runs[1].report.files[FILE].mutants.find((mutant: Json) => !seeded.executed.includes(reportKeys({ files: { [FILE]: { mutants: [mutant] } } })[0]))
    other.statusReason = "changed"
    expect(failuresOf(drift)[0]).toMatch(/^superset: run seeded: 1 mutant\(s\) neither executed nor byte-identical to the seed/)
    // The same drift recorded as executed is accepted.
    const recorded = clone(drift)
    recorded.runs[1].executed = keys
    expect(failuresOf(recorded)).toEqual([])
    expect(failuresOf(evidenceOf(C1, [cold, { ...seeded, executed: [...seeded.executed, "x"] }]))).toEqual(["superset: run seeded: 1 executed mutant(s) are not in its report: x"])
    expect(failuresOf(evidenceOf(C1, [cold, { ...seeded, targets: [...R, "y"], executed: [...seeded.executed, "y"] }]))).toContain("superset: run seeded: 1 mutant(s) of R are not in the run's scope or report: y")
  })

  it("profile: records an iterate profile and refuses to call it an attestation; refuses an ignoreStatic run", () => {
    expect(failuresOf(evidenceOf(C1, [cold], { profile: "iterate" }))).toEqual(['profile: profile "iterate" is recorded, and only an audit profile is an attestation'])
    const iterate = evidenceOf(C1, [cold])
    iterate.runs[0].report.config.ignoreStatic = true
    expect(failuresOf(iterate)).toEqual(["profile: run cold set ignoreStatic (the iterate profile), which no attestation accepts"])
  })

  it("versions: the recorded Stryker version is the one every report names; Node is recorded", () => {
    expect(failuresOf(evidenceOf(C1, [cold], { versions: { ...versions, stryker: "9.0.0" } }))[0]).toBe(`versions: run cold ran Stryker ${versions.stryker}, not the recorded 9.0.0`)
    expect(failuresOf(evidenceOf(C1, [cold], { versions: { stryker: versions.stryker } }))).toEqual(["versions: versions must record the Stryker and Node versions"])
  })

  it("input-hash: refuses a hash that is not the one recomputed at C; any covered input or version changes it", () => {
    expect(failuresOf(evidenceOf(C1, [cold], { inputHash: "0".repeat(64) }))).toEqual([`input-hash: the recorded input hash ${"0".repeat(64)} is not the hash at ${C1} (${inputHash(root, C1, "demo", versions)})`])
    const at = (commit: string, v = versions) => inputHash(root, commit, "demo", v)
    expect(at(C1)).toMatch(/^[0-9a-f]{64}$/)
    expect(at(C1)).toBe(at(C1))
    expect(at(C2)).not.toBe(at(C1)) // the register
    expect(at(C3)).not.toBe(at(C2)) // the tests
    expect(at(C1, { ...versions, node: "v0" })).not.toBe(at(C1))
    expect(at(C1, { ...versions, stryker: "0" })).not.toBe(at(C1))
  })

  it("input-hash: covers every tracked path a package test can reach, not only the package and its declared dependencies", () => {
    const at = (commit: string, pkg = "demo") => inputHash(root, commit, pkg, versions)
    // Another package's src that no package.json declares (translate's tests import ../../front/src/… this way).
    const lib0 = commitOnto(root, C1, { "packages/lib/src/x.ts": "export const x = 1\n" })
    const lib1 = commitOnto(root, lib0, { "packages/lib/src/x.ts": "export const x = 2\n" })
    expect(at(lib1)).not.toBe(at(lib0))
    // A root fixture (fixtures/golden/tsir is read by the tsir, front and translate tests).
    const gold0 = commitOnto(root, C1, { "fixtures/golden/tsir/a.tsir.json": "{}\n" })
    const gold1 = commitOnto(root, gold0, { "fixtures/golden/tsir/a.tsir.json": '{"a":1}\n' })
    expect(at(gold1)).not.toBe(at(gold0))
    expect(at(gold0)).not.toBe(at(C1))
    // Root scripts, spec, Lean sources and toolchain files.
    for (const file of ["scripts/check-assumptions.mjs", "spec/components/005-tsir-v0.md", "lean/TsLean/Value.lean", "lean-toolchain", "fixtures/type-baseline.json"]) {
      expect(at(commitOnto(root, C1, { [file]: "x\n" })), file).not.toBe(at(C1))
    }
    // A mode change.
    expect(at(commitOnto(root, C1, { [FILE]: { content: readFileSync(path.join(FIXTURE, FILE), "utf8"), mode: "100755" } }))).not.toBe(at(C1))
    // Planning and documentation are not inputs; the equivalence register is, although it lives under .plan/.
    const planned = commitOnto(root, C1, { ".plan/TRACKER.md": "x\n", ".tasks/TRACKER.md": "x\n", "docs/cli.md": "x\n", "PRD.md": "x\n" })
    expect(at(planned)).toBe(at(C1))
    // Source files anywhere are inputs: check-lean-seam (run by the cli tests) reads every tracked one, tests/ included.
    for (const file of ["tests/other.test.ts", ".tasks/x.mjs", "docs/x.js"]) expect(at(commitOnto(root, C1, { [file]: "x\n" })), file).not.toBe(at(C1))
    expect(at(commitOnto(root, C1, { [REGISTER_PATH]: "{}\n" }))).not.toBe(at(C1))
    expect(isInputPath(REGISTER_PATH)).toBe(true)
    expect(isInputPath(".plan/PROTOCOL.md")).toBe(false)
    expect(isInputPath("docs-extra/x.md")).toBe(true)
    expect(isInputPath("PRD.md.bak")).toBe(true)
    expect(isInputPath(".tasks/x.mjs")).toBe(true)
    expect(isInputPath(".tasks/TRACKER.md")).toBe(false)
  })

  it("input-hash: in this repository, a front/src-only commit changes translate's hash and a golden-only commit changes tsir's", () => {
    const at = (commit: string, pkg: string) => inputHash(REPO, git(REPO, "rev-parse", commit), pkg, versions)
    // 4fd0090b changes only packages/front/src/types.ts; 125604ba only fixtures/golden/tsir/apps__permission-provenance.tsir.json.
    expect(git(REPO, "show", "--name-only", "--format=", "4fd0090b")).toBe("packages/front/src/types.ts")
    expect(at("4fd0090b", "translate")).not.toBe(at("4fd0090b~1", "translate"))
    expect(git(REPO, "show", "--name-only", "--format=", "125604ba")).toBe("fixtures/golden/tsir/apps__permission-provenance.tsir.json")
    expect(at("125604ba", "tsir")).not.toBe(at("125604ba~1", "tsir"))
  })

  it("input-hash: no package test, package source, or root script a package test names reads a NON_INPUT_PATHS entry", () => {
    const tracked = git(REPO, "ls-files", "packages").split("\n").filter((file) => /^packages\/[^/]+\/(src|test)\/.*\.(ts|tsx|mts|cts|mjs|js|json)$/.test(file))
    const scripts = new Set<string>()
    for (const file of tracked.filter((name) => name.includes("/test/"))) {
      for (const match of readFileSync(path.join(REPO, file), "utf8").matchAll(/\bscripts\/[A-Za-z0-9_./-]+\.(?:mjs|mts|js|ts)\b/g)) {
        if (existsSync(path.join(REPO, match[0]))) scripts.add(match[0])
      }
    }
    expect(scripts.size).toBeGreaterThan(0)
    // Comments may cite planning files; code may not read them.
    const code = (file: string) => readFileSync(path.join(REPO, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1")
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const offenders: string[] = []
    for (const file of [...tracked, ...scripts]) {
      const text = code(file)
      for (const entry of NON_INPUT_PATHS) {
        const name = escape(entry.replace(/\/$/, ""))
        // A path use: quoted or after a slash, then a quote, a slash, or a backtick.
        if (new RegExp(`(?:["'\`]|\\.\\./|\\./)${name}(?:["'\`/])`).test(text)) offenders.push(`${file}: ${entry}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it("equivalents: rejects a handoff-only equivalent (not in the committed register)", () => {
    // At C1 there is no register: a claimed equivalent is handoff-only.
    expect(failuresOf(evidenceOf(C1, [cold], { equivalents: [staleKey] }))).toEqual([
      `equivalents: 1 claimed equivalent(s) are not applicable entries of the committed register ${REGISTER_PATH} at ${C1}: ${staleKey}`,
    ])
    // At C2 the register holds it: accepted, and it leaves the denominator.
    const registered = verify(evidenceOf(C2, [cold], { equivalents: [staleKey] }), C2, { root })
    expect(registered.failures).toEqual([])
    expect(present(registered.score).counts.equivalent).toBe(1)
    // Without a claim the register still applies; a survivor not in it is refused.
    expect(present(verify(evidenceOf(C2, [cold]), C2, { root }).score).counts.equivalent).toBe(1)
    const other = survivors.find((key) => key !== staleKey) as string
    expect(failuresOf(evidenceOf(C2, [cold], { equivalents: [other] }))[0]).toMatch(/^equivalents: 1 claimed equivalent\(s\) are not applicable entries/)
  })

  it("equivalents: refuses evidence at a commit whose register is unparsable or invalid", () => {
    const readSource = gitSource(root)
    const at = (text: string) => (commit: string, file: string) => (file === REGISTER_PATH ? text : readSource(commit, file))
    expect(verify(evidenceOf(C2, [cold]), C2, { root, readSource: at("{") }).failures[0]).toMatch(new RegExp(`^equivalents: ${REGISTER_PATH.replace(".", "\\.")} at ${C2} does not parse`))
    expect(verify(evidenceOf(C2, [cold]), C2, { root, readSource: at('{"entries":[{}]}') }).failures[0]).toMatch(/^equivalents: .* is invalid: entry 0 must have exactly the fields/)
  })

  it("names every clause it checks", () => {
    expect(VERIFY_CLAUSES).toEqual(["format", "source", "scope", "kind", "dry-run", "superset", "timeouts", "enumeration", "profile", "versions", "input-hash", "equivalents"])
  })
})

describe("publish and the ledger branch (D-15 decision 6)", () => {
  /** A fresh repository at C1 (each publish test owns its ledger). */
  function repoAtC1(): string {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-pub-"))
    outputOf("git", ["clone", "-q", "--no-local", root, dir], { env: GIT_ENV })
    git(dir, "config", "user.name", "t")
    git(dir, "config", "user.email", "t@t")
    git(dir, "checkout", "-q", "-B", "main", C1)
    return dir
  }
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })

  it("writes only to mutation-ledger: main's ref and tree, HEAD, the index and the working tree are unchanged", () => {
    const repo = repoAtC1()
    dirs.push(repo)
    const state = () => ({ main: git(repo, "rev-parse", "main"), head: git(repo, "rev-parse", "HEAD"), tree: git(repo, "rev-parse", "main^{tree}"), index: git(repo, "write-tree"), status: git(repo, "status", "--porcelain", "--untracked-files=all"), refs: git(repo, "for-each-ref", "--format=%(refname)", "refs/heads") })
    const before = state()
    const evidence = evidenceOf(C1, [cold, seeded])
    const { ledgerCommit, dir, manifest } = publish(evidence, { root: repo, date: "2026-12-03" })
    const after = state()
    expect({ ...after, refs: undefined }).toEqual({ ...before, refs: undefined })
    expect(after.refs.split("\n").sort()).toEqual([...before.refs.split("\n"), LEDGER_REF].sort())
    expect(git(repo, "rev-parse", LEDGER_REF)).toBe(ledgerCommit)
    expect(dir).toBe(attestationDir("demo", C1, evidence.inputHash))
    expect(git(repo, "ls-tree", "-r", "--name-only", LEDGER_BRANCH).split("\n")).toEqual([`${dir}/evidence.json.gz`, `${dir}/manifest.json`, `${dir}/report.json.gz`])
    // An orphan branch: its root commit has the empty tree, and it shares no commit with main.
    const rootCommit = git(repo, "rev-list", "--max-parents=0", LEDGER_BRANCH)
    expect(git(repo, "rev-parse", `${rootCommit}^{tree}`)).toBe("4b825dc642cb6eb9a060e54bf8d69288fbee4904")
    expect(() => git(repo, "merge-base", LEDGER_BRANCH, "main")).toThrow()
    expect(manifest).toMatchObject({ format: MANIFEST_FORMAT, package: "demo", commit: C1, date: "2026-12-03", verdict: "green", inputHash: evidence.inputHash, versions })
    expect(manifest.provenance).toEqual([{ id: "cold", kind: "cold" }, { id: "seeded", kind: "seeded", seedFrom: ["cold"], targets: R.length, executed: seeded.executed.length }])
    expect(manifest.scopes).toEqual([{ id: "cold", scope: "full" }, { id: "seeded", scope: "full" }])
    // The local cache is a copy, under the gitignored cache directory.
    expect(existsSync(path.join(repo, CACHE_DIR, dir, "manifest.json"))).toBe(true)
    expect(readFileSync(path.join(repo, CACHE_DIR, dir, "manifest.json"), "utf8")).toBe(git(repo, "show", `${LEDGER_BRANCH}:${dir}/manifest.json`) + "\n")
  }, 60_000)

  it("refuses refused evidence and a second attestation at the same path; appends a later one on top", () => {
    const repo = repoAtC1()
    dirs.push(repo)
    expect(() => publish(evidenceOf(C1, shards), { root: repo })).toThrow(/refused evidence is not published/)
    expect(git(repo, "for-each-ref", LEDGER_REF)).toBe("")
    const first = publish(evidenceOf(C1, [cold]), { root: repo, date: "2026-12-03" })
    expect(() => publish(evidenceOf(C1, [cold]), { root: repo })).toThrow(/already holds an attestation/)
    git(repo, "checkout", "-q", C3)
    const later = publish(evidenceOf(C3, [coldC3], { enumeration: enumerationOf(reportKeys(coldC3.report).sort()) }), { root: repo, date: "2026-12-04" })
    expect(later.manifest.verdict).toBe("red")
    expect(git(repo, "rev-parse", `${later.ledgerCommit}^`)).toBe(first.ledgerCommit)
    expect(latestAttestations(repo).get("demo")?.dir).toBe(later.dir)
  }, 60_000)

  it("moves the ledger ref only by compare-and-swap", () => {
    const repo = repoAtC1()
    dirs.push(repo)
    const { ledgerCommit } = publish(evidenceOf(C1, [cold]), { root: repo, date: "2026-12-03" })
    const parent = git(repo, "rev-parse", `${ledgerCommit}^`)
    expect(() => casUpdateRef(repo, LEDGER_REF, parent, C1)).toThrow()
    expect(git(repo, "rev-parse", LEDGER_REF)).toBe(ledgerCommit)
    expect(() => casUpdateRef(repo, "refs/heads/other", parent, "0".repeat(40))).not.toThrow()
    expect(() => casUpdateRef(repo, "refs/heads/other", ledgerCommit, "0".repeat(40))).toThrow()
  }, 60_000)

  it("check-step 66 verifies a fixture attestation from the ledger branch, and reports no attestation without one", () => {
    const repo = repoAtC1()
    dirs.push(repo)
    const lines: string[] = []
    const errors: string[] = []
    const io = { root: repo, log: (line: string) => lines.push(line), error: (line: string) => errors.push(line) }
    expect(runStep(io)).toBe(0)
    expect(lines).toEqual(["mutation attestation: no attestation (no mutation-ledger branch, or it holds none); enforcement is T-P2-108"])
    publish(evidenceOf(C1, [cold, seeded]), { root: repo, date: "2026-12-03" })
    lines.length = 0
    // The step reads the ledger by commit, whatever is checked out.
    git(repo, "checkout", "-q", C3)
    expect(runStep(io)).toBe(0)
    expect(errors).toEqual([])
    expect(lines.filter((line) => line.includes(" demo: "))).toEqual([
      expect.stringMatching(new RegExp(`^mutation attestation: demo: >= 80 attested at ${C1.slice(0, 12)} \\(2026-12-03\\), strict full-denominator \\d+\\.\\d\\d % \\(\\d+/${keys.length}\\)`)),
    ])
    expect(lines).toContain("mutation attestation: tsir: no attestation")
    const read = readAttestation(repo, latestAttestations(repo).get("demo")?.dir as string)
    expect(read.integrity).toEqual([])
    expect(read.result?.verdict).toBe("green")
  }, 60_000)

  it("check-step 66 fails on a broken ledger entry and re-verifies instead of trusting the manifest", () => {
    const repo = repoAtC1()
    dirs.push(repo)
    const { dir } = publish(evidenceOf(C1, [cold]), { root: repo, date: "2026-12-03" })
    // Rewrite the manifest on the ledger with a wrong report hash.
    const manifest = JSON.parse(git(repo, "show", `${LEDGER_BRANCH}:${dir}/manifest.json`))
    const rewrite = (data: Json, other: Record<string, Buffer> = {}) => {
      const index = path.join(repo, ".git", "tmp-index")
      const env = { ...GIT_ENV, GIT_INDEX_FILE: index }
      outputOf("git", ["read-tree", LEDGER_REF], { cwd: repo, env })
      for (const [name, content] of Object.entries({ "manifest.json": Buffer.from(canonicalJson(data)), ...other })) {
        const blob = outputOf("git", ["hash-object", "-w", "--stdin"], { cwd: repo, input: content }).trim()
        outputOf("git", ["update-index", "--cacheinfo", `100644,${blob},${dir}/${name}`], { cwd: repo, env })
      }
      const tree = outputOf("git", ["write-tree"], { cwd: repo, env }).trim()
      const commit = outputOf("git", ["commit-tree", tree, "-p", LEDGER_REF, "-m", "tamper"], { cwd: repo, env }).trim()
      git(repo, "update-ref", LEDGER_REF, commit)
      rmSync(index, { force: true })
    }
    rewrite({ ...manifest, verdict: "red" })
    const lines: string[] = []
    const errors: string[] = []
    const io = { root: repo, log: (line: string) => lines.push(line), error: (line: string) => errors.push(line) }
    expect(runStep(io)).toBe(0)
    expect(lines.find((line) => line.includes(" demo: "))).toMatch(/>= 80 attested .*; the manifest says red$/)
    rewrite({ ...manifest, reportSha256: "0".repeat(64) })
    expect(runStep(io)).toBe(1)
    expect(errors).toEqual([`mutation attestation: demo: the ledger entry is broken: ${dir}/report.json.gz does not hash to the manifest's reportSha256`])
    rewrite({ ...manifest, evidenceSha256: "0".repeat(64) })
    expect(readAttestation(repo, dir).integrity).toEqual([`${dir}/evidence.json.gz does not hash to the manifest's evidenceSha256`])
    rewrite({ ...manifest, inputHash: "1".repeat(64) })
    expect(readAttestation(repo, dir).integrity).toEqual([`${dir}: the evidence's package, commit or input hash is not the manifest's`])
    // D-16: a manifest whose scope is not its evidence's (here: a whole-package evidence) is broken.
    rewrite({ ...manifest, scope: { name: "front-core", files: [] } })
    expect(readAttestation(repo, dir).integrity).toEqual([`${dir}: the manifest's scope is not the evidence's (D-16)`])
    const forged = gzipSync(canonicalJson({ files: {} }))
    rewrite({ ...manifest, reportSha256: createHash("sha256").update(forged).digest("hex") }, { "report.json.gz": forged })
    expect(readAttestation(repo, dir).integrity).toEqual([`${dir}/report.json.gz is not the merge of its evidence`])
    rewrite({ ...manifest, format: "x" })
    expect(readAttestation(repo, dir).integrity).toEqual([`${dir}/manifest.json is not a ${MANIFEST_FORMAT} manifest`])
    expect(readAttestation(repo, "attestations/demo/nowhere").integrity[0]).toBe("attestations/demo/nowhere/manifest.json is missing from mutation-ledger")
  }, 60_000)

  it("attestationLine reports a refused attestation", () => {
    const line = attestationLine("demo", { manifest: { commit: C1, date: "d", verdict: "green", inputHash: "h" }, result: { verdict: "refused", failures: ["profile: x"] }, integrity: [] })
    expect(line).toBe(`mutation attestation: demo: refused at ${C1.slice(0, 12)} (d): profile: x`)
  })
})

describe("wiring", () => {
  it("stryker.config.mjs mutates exactly fullMutateScope(pkg) unless TSL_STRYKER_MUTATE narrows it", async () => {
    vi.stubEnv("TSL_STRYKER_PACKAGE", "tsir")
    vi.stubEnv("TSL_STRYKER_MUTATE", "")
    // isolate: false: another file in this worker may have left stryker.config.mjs cached (evaluated, or rejected, under
    // its own environment: tests/mutation-gate.test.ts's iterate/B case, T-P4-22 census); evaluate it afresh.
    vi.resetModules()
    const config = (await import("../stryker.config.mjs")).default
    vi.unstubAllEnvs()
    expect(config.mutate).toEqual(fullMutateScope("tsir"))
  })

  it("the CLI verifies an evidence file and prints usage otherwise", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-cli-"))
    try {
      const file = path.join(dir, "evidence.json")
      writeFileSync(file, JSON.stringify(evidenceOf(C1, [cold])))
      const out: string[] = []
      const err: string[] = []
      const io = { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => err.push(s) } }
      expect(await main(["verify", file, "--root", root], io as never)).toBe(0)
      expect(out.join("")).toMatch(new RegExp(`^mutation-ledger: demo at ${C1}: green, strict full-denominator`))
      expect(await main(["verify", file, "--root", root, "--commit", C2], io as never)).toBe(1)
      expect(await main(["latest", "--root", root], io as never)).toBe(0)
      expect(out.at(-1)).toBe("mutation-ledger: no attestation\n")
      expect(await main(["nope"], io as never)).toBe(2)
      expect(err.at(-1)).toMatch(/^usage:/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("the .gitignore keeps the cache out of git", () => {
    expect(readFileSync(path.join(REPO, ".gitignore"), "utf8").split("\n")).toContain(`${CACHE_DIR}/`)
  })
})

describe("reports larger than one JS string (T-P4-25)", () => {
  // The runner's Phase B of translate at 1281d1f4 died 1.4 s after it started, on "Invalid string length": seededRerun
  // wrote its seed with JSON.stringify(withoutTargets(seed, R)), and a merged report spells every test as its test key in
  // every mutant's coveredBy. Everything here is built in memory: no Stryker run (owner decision 2026-12-13).
  const SYN_FILE = "packages/translate/src/synthetic.ts"
  const SYN_TEST_FILE = "packages/translate/test/synthetic.test.ts"
  /**
   * A report of translate's shape at a size whose merged form no string can hold: `mutants` mutants each covered by
   * every one of `tests` tests, whose names are as long as translate's nested describe paths.
   */
  function translateSizeReport(mutants: number, tests: number): Json {
    const ids = Array.from({ length: tests }, (_, i) => String(i))
    const padding = "x".repeat(220)
    return {
      schemaVersion: "2",
      thresholds: { high: 80, low: 60 },
      files: {
        [SYN_FILE]: {
          language: "typescript",
          source: "export const synthetic = 1\n",
          mutants: Array.from({ length: mutants }, (_, j) => ({
            id: String(j),
            mutatorName: "ArithmeticOperator",
            replacement: "a - b",
            location: { start: { line: j + 1, column: 3 }, end: { line: j + 1, column: 8 } },
            status: j % 7 === 0 ? "Ignored" : "Killed",
            ...(j % 7 === 0 ? { statusReason: STATIC_REASON, static: true } : { killedBy: [ids[j % tests]], static: false }),
            coveredBy: ids,
          })),
        },
      },
      testFiles: {
        [SYN_TEST_FILE]: { source: "", tests: ids.map((id, i) => ({ id, name: `translate > declarations > ${padding} > case ${i}`, location: { start: { line: i + 1, column: 3 } } })) },
      },
    }
  }
  /** Whether two reports normalize to the same mutants (results and coverage, by test key) and tests. */
  function sameNormalized(a: Json, b: Json): boolean {
    const [x, y] = [normalizeReport(a), normalizeReport(b)]
    if (x.mutants.size !== y.mutants.size || x.tests.size !== y.tests.size) return false
    for (const [key, { mutant }] of x.mutants) {
      const other = y.mutants.get(key)?.mutant
      if (other === undefined || resultFingerprint(other) !== resultFingerprint(mutant) || (other.coveredBy ?? []).join("\0") !== (mutant.coveredBy ?? []).join("\0")) return false
    }
    for (const key of x.tests.keys()) if (!y.tests.has(key)) return false
    return true
  }

  let raw: Json
  let seed: Json
  let targets: string[]
  beforeAll(() => {
    raw = translateSizeReport(1500, 1500)
    targets = auditTargets(raw).B
    seed = withoutTargets(raw, targets)
  }, 120_000)

  it("reproduces the Phase B failure: the seed's JSON.stringify exceeds V8's string limit", () => {
    // seededRerun before T-P4-25: writeFileSync(seedFile, JSON.stringify(seeded)), seeded = withoutTargets(seed, targets).
    expect(targets.length).toBeGreaterThan(0)
    expect(() => JSON.stringify(seed)).toThrow(/Invalid string length/)
  }, 120_000)

  it("writeSeedFile writes it with short test ids, in chunks, as a file Stryker's one JSON.parse reads back to the same report", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-seed-size-"))
    try {
      const file = path.join(dir, "seed.json")
      const chars = writeSeedFile(file, seed)
      expect(chars).toBeLessThan(MAX_STRING)
      expect(chars).toBeLessThan(MAX_STRING / 8)
      // Stryker's project-reader.js: JSON.parse(await fs.readFile(incrementalFile, "utf-8")).
      const read = JSON.parse(readFileSync(file, "utf8"))
      expect(sameNormalized(read, seed)).toBe(true)
      expect(reportKeys(read).filter((key) => targets.includes(key))).toEqual([])
      expect(existsSync(`${file}.partial`)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 120_000)

  it("publish's and readAttestation's canonical text of the merged report: canonicalJson fails, the chunked text does not", () => {
    // publish before T-P4-25: gzipSync(canonicalJson(result.merged)); readAttestation compared canonicalJson(merged).
    expect(() => canonicalJson(seed)).toThrow(/Invalid string length/)
    const bytes = jsonBuffer(seed, { canonical: true })
    expect(bytes.length).toBeGreaterThan(MAX_STRING)
    expect(sameJsonText(seed, bytes, { canonical: true })).toBe(true)
    const flipped = Buffer.from(bytes.subarray(0, 4096))
    flipped.writeUInt8(flipped.readUInt8(100) ^ 1, 100)
    expect(sameJsonText(seed, Buffer.concat([flipped, bytes.subarray(4096)]), { canonical: true })).toBe(false)
    expect(sameJsonText(seed, bytes.subarray(0, bytes.length - 1), { canonical: true })).toBe(false)
    expect(sameJsonText(seed, Buffer.concat([bytes, Buffer.from(" ")]), { canonical: true })).toBe(false)
    // readAttestation's evidence parse: above the limit, parseJson parses without one whole string.
    const parsed = parseJson(bytes)
    expect(sameNormalized(parsed, seed)).toBe(true)
  }, 300_000)

  it("seededRerun takes the translate-size seed to the worker as a file Stryker reads, and records what the worker ran", async () => {
    // The Phase B call of the runner, with the Stryker worker replaced by one that reads the seed as Stryker does.
    let read: Json
    const worker = async (mode: string, _root: string, _config: string, seedFile: string) => {
      expect(mode).toBe("seeded")
      read = JSON.parse(readFileSync(seedFile, "utf8"))
      return { dryRun: "complete", plans: targets.map((key) => ({ key, plan: "Run" })), report: raw, sampledLoad: [0, 0] }
    }
    const run = await seededRerun(raw, targets, { worker, id: "phase-B", seedFrom: ["phase-A"] })
    expect(run).toMatchObject({ id: "phase-B", kind: "seeded", scope: "full", dryRun: "green", seedFrom: ["phase-A"], targets: [...targets].sort(), executed: [...targets].sort() })
    expect(sameNormalized(read, seed)).toBe(true)
  }, 120_000)

  it("writeSeedFile refuses, before Stryker starts, a seed whose text would still exceed what Stryker can read", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-seed-limit-"))
    try {
      const file = path.join(dir, "seed.json")
      const small = withoutTargets(cold.report, [])
      const chars = writeSeedFile(file, small)
      expect(() => writeSeedFile(file, small, { limit: chars - 1 })).toThrow(new RegExp(`^the seed is ${chars} characters even with short test ids, above the ${chars - 1} Stryker can read as one string$`))
      expect(existsSync(file)).toBe(false)
      expect(writeSeedFile(file, small, { limit: chars })).toBe(chars)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("compactTestIds keeps every test's identity, so the seed normalizes to the same report; an unknown id is kept", () => {
    const merged = withoutTargets(cold.report, R)
    const compact = compactTestIds(merged)
    expect(sameNormalized(compact, merged)).toBe(true)
    expect(normalizeReport(compact)).toEqual(normalizeReport(merged))
    const ids = Object.values(compact.testFiles).flatMap((slot: Json) => slot.tests.map((test: Json) => test.id))
    expect(ids.every((id: string) => /^[0-9a-z]+$/.test(id))).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
    // A coveredBy id no test carries ("0") is kept, and no short id takes its spelling.
    const foreign = {
      files: { f: { source: "", mutants: [{ id: "m", mutatorName: "M", replacement: "r", location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } }, status: "Killed", killedBy: ["x"], coveredBy: ["x", "0"] }] } },
      testFiles: { t: { source: "", tests: [{ id: "x", name: "a" }, { id: "y", name: "b" }] } },
    }
    const out = compactTestIds(foreign)
    expect(out.testFiles.t.tests.map((test: Json) => test.id)).toEqual(["1", "2"])
    expect(out.files.f.mutants[0]).toMatchObject({ killedBy: ["1"], coveredBy: ["1", "0"] })
    expect(normalizeReport(out)).toEqual(normalizeReport(foreign))
    // Equal ids stay equal (a test id listed twice maps to one short id); a report without testFiles keeps none.
    expect(compactTestIds({ files: {}, testFiles: { t: { tests: [{ id: "x", name: "a" }, { id: "x", name: "b" }] } } }).testFiles.t.tests.map((t: Json) => t.id)).toEqual(["0", "0"])
    expect("testFiles" in compactTestIds({ files: {} })).toBe(false)
  })

  it("emitJson writes JSON.stringify's bytes, or canonicalJson's, in chunks of about a million characters", () => {
    const edge: Json = {
      b: 1,
      a: [1, undefined, () => 1, Symbol("s"), {}, [], null, -0, 1e21, 0.1, Number.NaN, Number.POSITIVE_INFINITY, true, false],
      10: "ten",
      2: "two",
      "01": "not an index",
      4294967295: "not an index either",
      "": "empty key",
      "  é \n \" \\": "escapes \u0000 😀",
      skipped: undefined,
      nothing: { gone: undefined, fn: () => 1 },
      nested: { z: [{ y: [] }, { x: {} }], a: "a" },
    }
    const big = Array.from({ length: 300_000 }, (_, i) => ({ key: `entry ${i}`, value: i }))
    for (const value of [edge, big, cold.report, withoutTargets(cold.report, R), "a string", 12, null, [], {}]) {
      expect(jsonBuffer(value).toString("utf8")).toBe(JSON.stringify(value))
      expect(jsonBuffer(value, { canonical: true }).toString("utf8")).toBe(canonicalJson(value))
    }
    // toJSON, as JSON.stringify calls it (not canonicalJson, which rebuilds every object first).
    const dated = { at: new Date(0), list: [new Date(1)] }
    expect(jsonBuffer(dated).toString("utf8")).toBe(JSON.stringify(dated))
    expect(jsonBuffer(dated, { canonical: true }).toString("utf8")).toBe(canonicalJson(dated))
    const chunks: string[] = []
    const total = emitJson(big, (chunk: string) => chunks.push(chunk))
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks.slice(0, -1).every((chunk) => chunk.length >= 1 << 20 && chunk.length < (1 << 20) + 64)).toBe(true)
    expect(total).toBe(JSON.stringify(big).length)
    expect(() => emitJson(undefined, () => {})).toThrow(/no JSON text/)
  })

  it("parseJson builds what JSON.parse builds, and parseLargeJson too (forced with limit 0); it refuses what JSON.parse refuses", () => {
    const texts = [
      JSON.stringify(cold.report),
      canonicalJson(withoutTargets(cold.report, R)),
      '{"b":1,"a":[1,null,{},[],-0,1e21,0.5,-1.5E-3,true,false],"10":"ten","2":"two","\\u2028 é \\n \\" \\\\":"\\u0000 \\ud83d\\ude00 \\/"}',
      ' \t\r\n[ "x" , { "y" : [ ] } ] \n',
      '"top"',
      "-12.5e+2",
      "null",
    ]
    for (const text of texts) {
      const expected = JSON.parse(text)
      for (const parsed of [parseJson(Buffer.from(text)), parseJson(Buffer.from(text), { limit: 0 }), parseLargeJson(Buffer.from(text))]) {
        expect(parsed).toEqual(expected)
        expect(JSON.stringify(parsed)).toBe(JSON.stringify(expected))
      }
    }
    // An own "__proto__" key stays an own property, as with JSON.parse; the prototype is untouched.
    const proto = parseLargeJson(Buffer.from('{"__proto__":{"polluted":1},"a":1}'))
    expect(Object.getPrototypeOf(proto)).toBe(Object.prototype)
    expect(Object.keys(proto)).toEqual(["__proto__", "a"])
    expect(proto.polluted).toBeUndefined()
    for (const bad of ['{"a":1,}', "[1 2]", '"abc', '{"a":1} x', "tru", '{"a" 1}', "{1:2}", "[1,]", "", '"a\u0001"', "-", "{", "[", '{"a":1']) {
      expect(() => JSON.parse(bad)).toThrow(SyntaxError)
      expect(() => parseLargeJson(Buffer.from(bad))).toThrow(SyntaxError)
    }
  })

  it("the worker hand-off and the saved Phase A: writeJsonFile and readJsonFile round-trip, through a renamed temporary", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-json-file-"))
    try {
      const file = path.join(dir, "out.json")
      const value = { dryRun: "complete", plans: [{ key: "k", plan: "Run" }], report: cold.report }
      expect(writeJsonFile(file, value)).toBe(JSON.stringify(value).length)
      expect(readFileSync(file, "utf8")).toBe(JSON.stringify(value))
      expect(readJsonFile(file)).toEqual(JSON.parse(JSON.stringify(value)))
      expect(readJsonFile(file, { limit: 0 })).toEqual(JSON.parse(JSON.stringify(value)))
      expect(existsSync(`${file}.partial`)).toBe(false)
      const failing = path.join(dir, "failing.json")
      const thrown = new Error("emit failed mid-write")
      const poisoned = { head: "x".repeat(2 ** 21), tail: { toJSON: () => { throw thrown } } }
      expect(() => writeJsonFile(failing, poisoned)).toThrow(thrown)
      expect(existsSync(`${failing}.partial`)).toBe(false)
      expect(existsSync(failing)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("a seeded worker tolerates only Stryker's own oversized write of the temporary seed file, after the report was recorded", () => {
    const overflow = new RangeError("Invalid string length")
    const done = { report: {}, plans: [] }
    expect(isSeedWriteOverflow(overflow, "seeded", done)).toBe(true)
    expect(isSeedWriteOverflow(overflow, "cold", done)).toBe(false)
    expect(isSeedWriteOverflow(overflow, "seeded", { report: undefined, plans: [] })).toBe(false)
    expect(isSeedWriteOverflow(overflow, "seeded", { report: {}, plans: undefined })).toBe(false)
    expect(isSeedWriteOverflow(new Error("Invalid string length"), "seeded", done)).toBe(false)
    expect(isSeedWriteOverflow(new RangeError("Maximum call stack size exceeded"), "seeded", done)).toBe(false)
    // The worker's run: that failure is a warning, any other is thrown.
    const warnings: string[] = []
    const failing = (error: Error) => async () => {
      throw error
    }
    return Promise.all([
      expect(runStryker(failing(overflow), "seeded", done, (line: string) => warnings.push(line))).resolves.toBeUndefined(),
      expect(runStryker(failing(overflow), "cold", done, (line: string) => warnings.push(line))).rejects.toBe(overflow),
      expect(runStryker(failing(new Error("dry run failed")), "seeded", done, (line: string) => warnings.push(line))).rejects.toThrow("dry run failed"),
      expect(runStryker(async () => {}, "seeded", { report: undefined, plans: undefined })).resolves.toBeUndefined(),
    ]).then(() => expect(warnings).toEqual([expect.stringMatching(/^mutation-ledger worker: Stryker's own write of the temporary seed file failed after the report was recorded \(Invalid string length\)/)]))
  })

  it("auditRuns resumes from a saved Phase A (no cold run, Phase B seeded from it) and hands a new Phase A to onPhaseA before Phase B", async () => {
    const phaseA = { id: "phase-A", phase: "A", kind: "cold", scope: "full", dryRun: "green", report: { ...raw, config: { ignoreStatic: true, incremental: false } } }
    const order: string[] = []
    const seeded = async (_seed: Json, targets: string[], options: Json) => (order.push(`seeded ${options.id}`), { id: options.id, kind: "seeded", scope: "full", dryRun: "green", seedFrom: options.seedFrom, targets, executed: targets, report: raw })
    const cold = async () => (order.push("cold"), phaseA)
    const resumed = await auditRuns({ cold, seeded, phaseA, onPhaseA: () => order.push("onPhaseA") })
    expect(order).toEqual(["seeded phase-B"])
    expect(resumed.map((run: Json) => [run.id, run.seedFrom])).toEqual([["phase-A", undefined], ["phase-B", ["phase-A"]]])
    expect(resumed[0]).toBe(phaseA)
    order.length = 0
    const fresh = await auditRuns({ cold, seeded, onPhaseA: (run: Json) => order.push(`onPhaseA ${run.id} ${run.phase}`) })
    expect(order).toEqual(["cold", "onPhaseA phase-A A", "seeded phase-B"])
    expect(fresh.map((run: Json) => run.id)).toEqual(["phase-A", "phase-B"])
    await expect(auditRuns({ cold, seeded, phaseA: { ...phaseA, dryRun: "not green (error)" } })).rejects.toThrow(/^the saved Phase A cannot be resumed: its dry run is "not green \(error\)", not green$/)
  })

  it("isResumablePhaseA accepts only what auditRuns records for Phase A and verify requires of it", () => {
    const run = { id: "phase-A", phase: "A", kind: "cold", scope: "full", dryRun: "green", report: { files: {}, config: { incremental: false } } }
    expect(isResumablePhaseA(run)).toBeNull()
    expect(isResumablePhaseA(null)).toBe("it is not a run")
    expect(isResumablePhaseA({ ...run, id: "cold" })).toMatch(/not run "phase-A" of phase A$/)
    expect(isResumablePhaseA({ ...run, phase: "B" })).toMatch(/not run "phase-A" of phase A$/)
    expect(isResumablePhaseA({ ...run, kind: "seeded" })).toMatch(/not a cold full-scope run$/)
    expect(isResumablePhaseA({ ...run, scope: ["f"] })).toMatch(/not a cold full-scope run$/)
    expect(isResumablePhaseA({ ...run, dryRun: "not green (x)" })).toMatch(/not green$/)
    expect(isResumablePhaseA({ ...run, report: undefined })).toBe("it has no mutation-testing report")
    expect(isResumablePhaseA({ ...run, report: { config: {} } })).toBe("it has no mutation-testing report")
    expect(isResumablePhaseA({ ...run, report: { files: {}, config: { incremental: true } } })).toBe("its report ran incrementally")
  })

  it("a CLI failure prints the error's stack after its message", async () => {
    const err: string[] = []
    const io = { stdout: { write: () => true }, stderr: { write: (s: string) => err.push(s) } }
    expect(await main(["verify", path.join(tmpdir(), "tsl-no-such-dir", "evidence.json")], io as never)).toBe(1)
    expect(err.join("")).toMatch(/^mutation-ledger: ENOENT[^\n]*\n(?: {4}at .+\n)+$/)
    expect(stackFrames(new Error("x"))).toMatch(/^ {4}at .+\n/)
    expect(stackFrames("not an error")).toBe("")
    expect(stackFrames({ stack: "Error: x" })).toBe("")
  })
})

describe("a scoped front attestation (D-16, T-P2-154): front is attested over the committed front-core list only", () => {
  // Built in memory, no Stryker run: a throwaway repository with two front sources, a.ts (front-core) and b.ts
  // (front-rest), and evidence whose one Phase A report mutated exactly the front-core list.
  const A = "packages/front/src/a.ts"
  const B = "packages/front/src/b.ts"
  const TEST = "packages/front/test/a.test.ts"
  const FRONT_VERSIONS = { stryker: "9.9.9-test", node: "v-test" }
  const roots: string[] = []
  afterAll(() => {
    for (const dir of roots) rmSync(dir, { recursive: true, force: true })
  })

  const scopeFile = (core: string[], rest: string[]) => JSON.stringify({ "front-core": core, "front-rest": rest }, null, 2)

  /** The repository at C, and C. */
  const frontRepo = (core = [A], rest = [B]): { root: string; commit: string } => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-ledger-front-"))
    roots.push(dir)
    const files: Record<string, string> = {
      [A]: "export const a = true\n",
      [B]: "export const b = true\n",
      [TEST]: 'it("a", () => {})\n',
      "packages/front/package.json": JSON.stringify({ name: "@ts-lean/front" }),
      ".plan/mutation-scope.json": scopeFile(core, rest),
    }
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
      writeFileSync(path.join(dir, file), text)
    }
    git(dir, "init", "-q", "-b", "main")
    git(dir, "config", "user.name", "t")
    git(dir, "config", "user.email", "t@t")
    return { root: dir, commit: commitAll(dir, "front") }
  }

  const mutantOf = (id: string) => ({ id, mutatorName: "BooleanLiteral", replacement: "false", location: { start: { line: 1, column: 18 }, end: { line: 1, column: 22 } }, status: "Killed", killedBy: ["t1"], coveredBy: ["t1"] })
  /** A Stryker report of a run that mutated `mutate` and reported the mutants of `files`, every one killed. */
  const reportOf = (root: string, mutate: unknown[], files: string[] = mutate as string[]) => ({
    files: Object.fromEntries(files.map((file) => [file, { language: "typescript", source: readFileSync(path.join(root, file), "utf8"), mutants: [mutantOf(`${file}#1`)] }])),
    testFiles: { [TEST]: { source: readFileSync(path.join(root, TEST), "utf8"), tests: [{ id: "t1", name: "a", location: { start: { line: 1, column: 1 } } }] } },
    config: { mutate, incremental: false, concurrency: 1 },
    framework: { version: FRONT_VERSIONS.stryker },
  })
  const keyOf = (file: string) => reportKeys({ files: { [file]: { mutants: [mutantOf("x")] } } })[0]
  /** The T-P2-94 enumeration of the whole package (both files): the verifier restricts it to the scope. */
  const enumerationOfFront = (files = [A, B]) => ({ format: "tsl-mutation-plan/1", package: "front", files: Object.fromEntries(files.map((file) => [file, { mutants: [{ key: keyOf(file) }] }])) })
  const frontEvidence = ({ root, commit }: { root: string; commit: string }, extra: Record<string, unknown> = {}, report = reportOf(root, [A])): Json => ({
    format: EVIDENCE_FORMAT,
    package: "front",
    commit,
    profile: "audit",
    versions: FRONT_VERSIONS,
    inputHash: inputHash(root, commit, "front", FRONT_VERSIONS),
    enumeration: enumerationOfFront(),
    runs: [{ id: "phase-A", phase: "A", kind: "cold", scope: "full", dryRun: "green", report }],
    scope: { name: "front-core", files: [A] },
    ...extra,
  })
  const check = (repo: { root: string; commit: string }, evidence: Json) => verify(evidence, repo.commit, { root: repo.root })

  it("accepts a front-core attestation whose scope is the committed list at C and whose merge equals the enumeration restricted to it", () => {
    const repo = frontRepo()
    const result = check(repo, frontEvidence(repo))
    expect(result.failures).toEqual([])
    expect(result.verdict).toBe("green")
    expect(result.scope).toEqual({ name: "front-core", files: [A] })
    expect(reportKeys(result.merged)).toEqual([keyOf(A)])
    expect(present(result.score).counts.total).toBe(1)
  })

  it("refuses a front attestation that records no scope (a whole-package measurement), the front-rest scope, or a scope with no name", () => {
    const repo = frontRepo()
    const none = frontEvidence(repo)
    delete none.scope
    expect(check(repo, none).failures).toContain("scope: a front attestation records its scope front-core (D-16); this evidence records none, so it is a whole-package measurement, not a front-core attestation")
    // The whole package measured as before D-16: refused, not silently re-scoped.
    const whole = frontEvidence(repo, {}, reportOf(repo.root, fullMutateScope("front"), [A, B]))
    delete whole.scope
    expect(check(repo, whole).verdict).toBe("refused")
    expect(check(repo, whole).failures[0]).toMatch(/^scope: a front attestation records its scope front-core/)
    expect(check(repo, frontEvidence(repo, { scope: { name: "front-rest", files: [B] } })).failures[0]).toBe("scope: a front attestation is a front-core attestation (D-16), not \"front-rest\"; front-rest is advisory and never attested")
    expect(check(repo, frontEvidence(repo, { scope: { files: [A] } })).failures[0]).toMatch(/^scope: a front attestation records its scope front-core/)
  })

  it("refuses a recorded scope that differs from the committed list at C: narrower, wider, or the list moved at C", () => {
    const repo = frontRepo([A, B], [])
    const narrow = check(repo, frontEvidence(repo))
    expect(narrow.verdict).toBe("refused")
    expect(narrow.failures[0]).toBe(`scope: the recorded front-core scope (1 file(s)) is not .plan/mutation-scope.json#front-core at ${repo.commit} (2 file(s)); missing ${B}`)
    const other = frontRepo()
    expect(check(other, frontEvidence(other, { scope: { name: "front-core", files: [A, B] } }, reportOf(other.root, [A, B]))).failures[0]).toBe(`scope: the recorded front-core scope (2 file(s)) is not .plan/mutation-scope.json#front-core at ${other.commit} (1 file(s)); not listed ${B}`)
    // The scope file is read at C, not from the working tree.
    writeFileSync(path.join(other.root, ".plan/mutation-scope.json"), scopeFile([A, B], []))
    expect(check(other, frontEvidence(other)).failures).toEqual([])
    // No scope file at C.
    git(other.root, "rm", "-q", "-f", ".plan/mutation-scope.json")
    const gone = { root: other.root, commit: commitAll(other.root, "no scope file") }
    expect(check(gone, frontEvidence(gone)).failures[0]).toBe(`scope: the front-core scope cannot be read at ${gone.commit}: .plan/mutation-scope.json does not exist at ${gone.commit}`)
  })

  it("refuses runs whose real mutate is not the scope, and a merged key set that is not the scoped enumeration", () => {
    const repo = frontRepo()
    // The run mutated the whole package (its config.mutate is the package glob) under a front-core record.
    const whole = check(repo, frontEvidence(repo, {}, reportOf(repo.root, fullMutateScope("front"), [A])))
    expect(whole.failures).toEqual([`scope: run phase-A is recorded full-scope but mutated ${JSON.stringify(fullMutateScope("front"))}, not the full scope ${JSON.stringify([A])}`])
    // A front-rest mutant in the report (the run's mutate claims the scope): not in the scoped enumeration.
    const extra = check(repo, frontEvidence(repo, {}, reportOf(repo.root, [A], [A, B])))
    expect(extra.failures).toEqual([`enumeration: 1 merged mutant(s) are not in the enumeration at ${repo.commit}: ${keyOf(B)}`])
    // The enumeration at C lacks the scope's mutant, or holds one more in scope.
    expect(check(repo, frontEvidence(repo, { enumeration: enumerationOfFront([B]) })).failures).toEqual([`enumeration: 1 merged mutant(s) are not in the enumeration at ${repo.commit}: ${keyOf(A)}`])
    const more = enumerationOfFront()
    present(more.files[A]).mutants.push({ key: `${A}:9:1-9:2 BooleanLiteral "x"` })
    expect(check(repo, frontEvidence(repo, { enumeration: more })).failures).toEqual([`enumeration: 1 enumerated mutant(s) are missing from the merged report: ${A}:9:1-9:2 BooleanLiteral "x"`])
  })

  it("refuses a scope on a package attested whole", () => {
    expect(failuresOf(evidenceOf(C1, [cold], { scope: { name: "front-core", files: [] } }))).toEqual(['scope: demo is attested whole, but the evidence records the scope "front-core"; only front (front-core) records one (D-16)'])
  })

  it("publishes the scope in the manifest and re-reads it from the ledger", () => {
    const repo = frontRepo()
    const { dir, manifest } = publish(frontEvidence(repo), { root: repo.root, date: "2026-12-14" })
    expect(dir.startsWith(`attestations/front/${repo.commit}/`)).toBe(true)
    expect(manifest.scope).toEqual({ name: "front-core", files: [A] })
    const read = readAttestation(repo.root, dir)
    expect(read.integrity).toEqual([])
    expect(read.result?.verdict).toBe("green")
    expect(read.result?.scope).toEqual({ name: "front-core", files: [A] })
    const unscoped = frontEvidence(repo)
    delete unscoped.scope
    expect(() => publish(unscoped, { root: repo.root })).toThrow(/refused evidence is not published:\n  scope: a front attestation records its scope front-core/)
  })

  it("a manifest recording the evidence's scope name with another file list is a broken ledger entry (the runner's skip trusts it)", () => {
    const repo = frontRepo()
    const { dir, manifest } = publish(frontEvidence(repo), { root: repo.root, date: "2026-12-14" })
    const rewrite = (data: Json) => {
      const index = path.join(repo.root, ".git", "tmp-index")
      const env = { ...GIT_ENV, GIT_INDEX_FILE: index }
      outputOf("git", ["read-tree", LEDGER_REF], { cwd: repo.root, env })
      const blob = outputOf("git", ["hash-object", "-w", "--stdin"], { cwd: repo.root, input: canonicalJson(data) }).trim()
      outputOf("git", ["update-index", "--cacheinfo", `100644,${blob},${dir}/manifest.json`], { cwd: repo.root, env })
      const tree = outputOf("git", ["write-tree"], { cwd: repo.root, env }).trim()
      const commit = outputOf("git", ["commit-tree", tree, "-p", LEDGER_REF, "-m", "tamper"], { cwd: repo.root, env }).trim()
      git(repo.root, "update-ref", LEDGER_REF, commit)
      rmSync(index, { force: true })
    }
    // The same name, front-core, over a wider list and over an empty one: only the evidence's list [A] is consistent.
    for (const files of [[A, B], []]) {
      rewrite({ ...manifest, scope: { name: "front-core", files } })
      expect(readAttestation(repo.root, dir).integrity).toEqual([`${dir}: the manifest's scope is not the evidence's (D-16)`])
    }
    rewrite(manifest)
    expect(readAttestation(repo.root, dir).integrity).toEqual([])
  })

  it("the timeout re-confirmation of a scoped attestation re-runs over its scope (SCOPE_ENV from the evidence)", async () => {
    const repo = frontRepo()
    const report = reportOf(repo.root, [A])
    const { mutants } = present(report.files[A])
    mutants[0] = { ...present(mutants[0]), status: "Timeout", killedBy: [] }
    const seen: Json[] = []
    const seeded = async (_seed: Json, targets: string[], options: Json) => (seen.push({ targets, env: options.env }), { id: options.id, kind: "seeded", scope: "full", dryRun: "green", report, seedFrom: options.seedFrom, targets, executed: targets })
    const scoped = await reconfirmTimeouts(frontEvidence(repo, {}, report), { root: repo.root, seeded, sampleLoad: () => 0, sleep: async () => {} })
    expect(scoped.runs).toHaveLength(2)
    expect(seen[0].env[SCOPE_ENV]).toBe("front-core")
    const whole = frontEvidence(repo, {}, report)
    delete whole.scope
    await reconfirmTimeouts(whole, { root: repo.root, seeded, sampleLoad: () => 0, sleep: async () => {} })
    expect(SCOPE_ENV in seen[1].env).toBe(false)
  })

  it("the worker mutates exactly the committed scope list; the scope comes only from a run's env, never from the shell", () => {
    const repo = frontRepo()
    expect(scopeMutate(repo.root, "front-core")).toEqual([A])
    expect(scopeMutate(repo.root, "front-rest")).toEqual([B])
    expect(() => scopeMutate(repo.root, "front")).toThrow('TSL_LEDGER_SCOPE="front" is not a scope of .plan/mutation-scope.json')
    const empty = frontRepo([A, B], [])
    expect(() => scopeMutate(empty.root, "front-rest")).toThrow(".plan/mutation-scope.json#front-rest is empty: nothing to mutate")
    expect(coldOptions({}, "c.mjs", "p.mjs", [A]).mutate).toEqual([A])
    expect("mutate" in coldOptions({}, "c.mjs", "p.mjs")).toBe(false)
    expect(seededOptions({}, "c.mjs", "s.json", "p.mjs", undefined, [A]).mutate).toEqual([A])
    expect("mutate" in seededOptions({}, "c.mjs", "s.json", "p.mjs", 3)).toBe(false)
    expect(workerEnv({ [SCOPE_ENV]: "front-rest", A: "1" }, {})).toEqual({ A: "1" })
    expect(workerEnv({ [SCOPE_ENV]: "front-rest" }, { [SCOPE_ENV]: "front-core" })).toEqual({ [SCOPE_ENV]: "front-core" })
  })
})
