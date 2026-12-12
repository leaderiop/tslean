// The mutation gate's data and pure rules (T-P2-16, DoD 45). No process is started here: the runner is
// scripts/check-steps/65-mutation.mjs, and tests/mutation-gate.test.ts exercises these rules in-process.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { mutantKey } from "./scripts/mutation-enumerate.mjs"

/** The packages the gate measures, one Stryker run each (stryker.config.mjs reads TSL_STRYKER_PACKAGE). */
export const PACKAGES = ["tsir", "front", "translate"]

/**
 * The full-package mutate scope of a package: every TypeScript source of `packages/<pkg>/src`, declaration files
 * excluded. stryker.config.mjs mutates exactly this unless TSL_STRYKER_MUTATE narrows the run, and the T-P2-96 ledger
 * verifier (scripts/mutation-ledger.mjs) accepts a run as full-scope only when its report's `config.mutate` equals it
 * (D-15 decision 3).
 */
export const fullMutateScope = (pkg) => [`packages/${pkg}/src/**/*.ts`, `!packages/${pkg}/src/**/*.d.ts`]

/**
 * The DoD 45 threshold. Step 65 fails a run whose strict full-denominator score (fullDenominatorScore) is below it,
 * with Stryker's own `thresholds.break` set to 0 (T-P2-95); a direct `stryker run stryker.config.mjs` still breaks on
 * Stryker's standard score at this threshold.
 */
export const BREAK = 80

/**
 * The mutation profiles (D-15 decision 8, T-P2-100), one entry per measured package in each.
 *
 * - `iterate` (T-P2-70's behaviour): one run per package; translate sets Stryker's `ignoreStatic`. A static mutant (code
 *   that runs at module load, so per-test coverage cannot narrow it) otherwise runs every test of the package: in
 *   translate, 994 tests at about 5.5 min per mutant (T-P2-68). Under `ignoreStatic`, Stryker leaves a mutant that is
 *   only static out of the run and reports it as Ignored (STATIC_REASON), and runs a hybrid mutant (static, and covered
 *   by tests at runtime) against its covering tests only, with runtime activation, which builds load-time state with the
 *   original code and can give a false kill. So the iterate profile is for work units only (step 65's runs, slices,
 *   areas): its strict full-denominator score counts the only-static mutants undetected, and no attestation accepts it.
 * - `audit`: the only profile the verifier of scripts/mutation-ledger.mjs accepts. Phase A is the iterate run; when it
 *   set `ignoreStatic`, Phase B re-runs exactly the only-static mutants and Phase C every hybrid mutant Phase A
 *   reported Killed or Timeout, both with `ignoreStatic` off (every test, static activation, a full reload), through
 *   the seeded primitive, at full scope, at the same commit, merged by key (auditRuns, auditTargets). Phase A survivors
 *   stay survivors. Nothing is excluded from the score. When Phase A did not set `ignoreStatic` (tsir, front) it
 *   measured every mutant with full activation, and Phases B and C are empty.
 *
 * `packages.<pkg>.ignoreStatic` is Phase A's (the iterate run's) setting; it is the same in both profiles
 * (profileFailures checks it). stryker.config.mjs reads this table through ignoreStaticOf.
 */
export const PROFILES = Object.freeze({
  iterate: Object.freeze({
    attestation: false,
    phases: Object.freeze(["A"]),
    packages: Object.freeze({ tsir: Object.freeze({ ignoreStatic: false }), front: Object.freeze({ ignoreStatic: false }), translate: Object.freeze({ ignoreStatic: true }) }),
  }),
  audit: Object.freeze({
    attestation: true,
    phases: Object.freeze(["A", "B", "C"]),
    packages: Object.freeze({ tsir: Object.freeze({ ignoreStatic: false }), front: Object.freeze({ ignoreStatic: false }), translate: Object.freeze({ ignoreStatic: true }) }),
  }),
})

/** The profile a run uses when TSL_STRYKER_PROFILE is unset: work units iterate. */
export const DEFAULT_PROFILE = "iterate"

/** What each profile must be: its phases and whether it is an attestation. A profile outside this table is unknown. */
export const PROFILE_SHAPES = Object.freeze({ iterate: Object.freeze({ attestation: false, phases: ["A"] }), audit: Object.freeze({ attestation: true, phases: ["A", "B", "C"] }) })

/**
 * The stage of an audit that re-confirms timeouts and flaky-only kills (D-15 decision 9, T-P2-98) after Phases A to C;
 * like Phases B and C, it runs with full activation (`ignoreStatic` off). Only an attestation profile has it.
 */
export const RECONFIRM_PHASE = "reconfirm"

/**
 * Every reason a profile table is inconsistent (empty when it is consistent): exactly the profiles of PROFILE_SHAPES
 * (an unknown profile is rejected), each with its phases and attestation flag, each with one entry per measured package
 * and no other, each entry's `ignoreStatic` a boolean, and the audit's Phase A setting equal to the iterate run's.
 */
export function profileFailures(profiles) {
  if (profiles === null || typeof profiles !== "object" || Array.isArray(profiles)) return ["PROFILES is not a table of profiles"]
  const failures = []
  const known = Object.keys(PROFILE_SHAPES)
  for (const name of Object.keys(profiles)) if (!known.includes(name)) failures.push(`PROFILES has an unknown profile "${name}" (known: ${known.join(", ")})`)
  for (const [name, shape] of Object.entries(PROFILE_SHAPES)) {
    const profile = profiles[name]
    if (profile === undefined) {
      failures.push(`PROFILES has no "${name}" profile`)
      continue
    }
    if (!Array.isArray(profile?.phases) || profile.phases.join(",") !== shape.phases.join(",")) failures.push(`PROFILES.${name}.phases is ${JSON.stringify(profile?.phases)}, not ${JSON.stringify(shape.phases)}`)
    if (profile?.attestation !== shape.attestation) failures.push(`PROFILES.${name}.attestation is ${JSON.stringify(profile?.attestation)}, not ${shape.attestation}`)
    const packages = profile?.packages
    if (packages === null || typeof packages !== "object" || Array.isArray(packages)) {
      failures.push(`PROFILES.${name}.packages is not a table of packages`)
      continue
    }
    for (const pkg of Object.keys(packages)) if (!PACKAGES.includes(pkg)) failures.push(`PROFILES.${name} has an entry for "${pkg}", which is not a measured package (${PACKAGES.join(", ")})`)
    for (const pkg of PACKAGES) {
      if (packages[pkg] === undefined) failures.push(`PROFILES.${name} has no entry for the measured package "${pkg}"`)
      else if (typeof packages[pkg]?.ignoreStatic !== "boolean") failures.push(`PROFILES.${name}.packages.${pkg}.ignoreStatic is not a boolean`)
    }
  }
  const iterate = profiles.iterate?.packages
  const audit = profiles.audit?.packages
  for (const pkg of PACKAGES) {
    const phaseA = audit?.[pkg]?.ignoreStatic
    const run = iterate?.[pkg]?.ignoreStatic
    if (typeof phaseA === "boolean" && typeof run === "boolean" && phaseA !== run) failures.push(`PROFILES.audit Phase A of "${pkg}" sets ignoreStatic ${phaseA}, not the iterate run's ${run}`)
  }
  return failures
}

/**
 * Stryker's `ignoreStatic` for one run of `pkg` in `profile` at `phase`: Phase A's table setting; false in Phases B and
 * C and in the re-confirmation stage (full activation). Throws on an unknown profile, an unmeasured package, a phase
 * the profile does not have, or the re-confirmation stage outside an attestation profile.
 */
export function ignoreStaticOf(pkg, { profile = DEFAULT_PROFILE, phase = "A" } = {}, profiles = PROFILES) {
  const entry = Object.hasOwn(profiles, profile) ? profiles[profile] : undefined
  if (entry === undefined) throw new Error(`unknown mutation profile "${profile}" (known: ${Object.keys(profiles).join(", ")})`)
  if (!PACKAGES.includes(pkg) || entry.packages?.[pkg] === undefined) throw new Error(`the ${profile} profile has no entry for package "${pkg}"`)
  if (phase === RECONFIRM_PHASE) {
    if (entry.attestation !== true) throw new Error(`the ${profile} profile has no ${RECONFIRM_PHASE} stage (only an attestation profile re-confirms timeouts)`)
    return false
  }
  if (!entry.phases.includes(phase)) throw new Error(`the ${profile} profile has no phase "${phase}" (its phases: ${entry.phases.join(", ")})`)
  return phase === "A" ? entry.packages[pkg].ignoreStatic === true : false
}

/** The JSON report of a package's run: stryker.config.mjs writes it, step 65 reads its Ignored count. */
export const reportPath = (pkg) => `.reports/tmp/stryker/${pkg}/mutation.json`

/** The statusReason Stryker gives a mutant it left out under `ignoreStatic` (mutant-test-planner.js). */
export const STATIC_REASON = 'Static mutant (and "ignoreStatic" was enabled)'

/**
 * The number of static mutants a run left out: the mutants of a mutation-testing-report-schema report whose status is
 * Ignored for the `ignoreStatic` reason. A mutant ignored for another reason (a `// Stryker disable` comment) does not
 * count.
 */
export function staticIgnored(report) {
  let count = 0
  for (const file of Object.values(report?.files ?? {})) {
    for (const mutant of file?.mutants ?? []) {
      if (mutant.status === "Ignored" && mutant.statusReason === STATIC_REASON) count++
    }
  }
  return count
}

/**
 * The statusReason prefix of a Timeout Stryker gives when the mutant's hit counter passed its limit (an infinite loop
 * caught by the instrumenter, `Hit limit reached (<count>/<limit>)`, @stryker-mutator/api run-result-helpers.js). Such
 * a Timeout is deterministic and counts as detected; any other Timeout is time-based (D-15 decision 9).
 */
export const HIT_LIMIT_REASON = "Hit limit reached"

/** The report statuses fullDenominatorScore counts by name; any other status is counted as `other`, undetected. */
const STATUS_COUNTS = { Killed: "killed", Survived: "survived", NoCoverage: "noCoverage", Timeout: "timeout", Ignored: "ignored", CompileError: "compileError", RuntimeError: "runtimeError" }

/** Stryker's standard score: detected and undetected statuses; every other status is outside its denominator. */
const STRYKER_DETECTED = ["Killed", "Timeout"]
const STRYKER_UNDETECTED = ["Survived", "NoCoverage"]

const isHitLimit = (mutant) => typeof mutant.statusReason === "string" && mutant.statusReason.startsWith(HIT_LIMIT_REASON)

/** The mutant keys of an enumeration: a T-P2-94 plan (`files.<file>.mutants[].key`) or an iterable of keys. */
function enumeratedKeys(enumerated) {
  const keys = enumerated?.files !== undefined ? Object.values(enumerated.files).flatMap((slot) => (slot?.mutants ?? []).map((mutant) => mutant.key)) : [...enumerated]
  const seen = new Set()
  for (const key of keys) {
    if (seen.has(key)) throw new Error(`the enumeration lists mutant ${key} twice`)
    seen.add(key)
  }
  return seen
}

/** The mutant key of an equivalence-register entry: a key, `{ key: <key> }`, or a register entry with an object key. */
function registerKey(entry) {
  if (typeof entry === "string") return entry
  if (typeof entry.key === "string") return entry.key
  const { file, mutator, location, replacement } = entry.key
  return mutantKey(file, { location, mutatorName: mutator, replacement })
}

/**
 * The strict full-denominator score of a mutation-testing-report-schema report (D-15 decisions 8, 9 and 10), next to
 * Stryker's standard score.
 *
 * - standard: Stryker's score of the whole report, (Killed + Timeout) / (Killed + Timeout + Survived + NoCoverage),
 *   with its parts in `stryker: { detected, valid }`; Ignored, CompileError and RuntimeError mutants are outside its
 *   denominator, and neither the enumeration nor the register nor a confirmation changes it.
 * - strict: detected / every enumerated mutant. Detected = Killed, a Timeout whose statusReason is Hit limit reached,
 *   and a time-based Timeout whose key is in `confirmedTimeouts` (T-P2-98: re-run through the seeded primitive at load
 *   <= 24 with timeoutFactor x2, it timed out again). A Killed mutant whose key is in `unconfirmedKills` (T-P2-98: still
 *   killed only by known-flaky tests after that re-run) is not detected, and is counted in `kills.unconfirmed`. Every
 *   other mutant is undetected: Survived, NoCoverage, Ignored (static or not), CompileError, RuntimeError, an
 *   unconfirmed time-based Timeout, and a mutant enumerated but absent from the report (`missing`).
 * - The denominator is `enumerated` (T-P2-94: a tsl-mutation-plan/1 plan or the keys) when given, otherwise every mutant
 *   of the report. A report mutant outside a given enumeration is counted as `extra` and scores nothing.
 * - An undetected mutant whose key is an entry of `register` leaves the denominator (`equivalent`). Nothing else adjusts
 *   it. `register` is the entries of the committed equivalence register `.plan/mutation-equivalents.json` that apply
 *   at the scored commit (T-P2-109: applicableEntries of scripts/mutation-equivalents.mjs, which drops void entries);
 *   an entry is a register entry (`{ key: { file, mutator, location, replacement }, … }`), `{ key: <mutant key> }` or
 *   a mutant key. No other source of equivalents (a handoff, a comment) is read.
 *
 * Mutants are keyed with mutantKey (scripts/mutation-enumerate.mjs). Scores are percentages, or null when their
 * denominator is 0; a key listed twice in the report or the enumeration is an error.
 */
export function fullDenominatorScore(report, { enumerated, confirmedTimeouts = [], unconfirmedKills = [], register = [] } = {}) {
  const confirmed = new Set(confirmedTimeouts)
  const flakyOnly = new Set(unconfirmedKills)
  const kills = { unconfirmed: 0 }
  const equivalents = new Set(register.map(registerKey))
  const scope = enumerated === undefined ? undefined : enumeratedKeys(enumerated)
  const counts = { total: 0, detected: 0, killed: 0, survived: 0, noCoverage: 0, timeout: 0, ignored: 0, compileError: 0, runtimeError: 0, other: 0, missing: 0, extra: 0, equivalent: 0 }
  const timeouts = { hitLimit: 0, timeBased: 0, confirmed: 0 }
  const stryker = { detected: 0, valid: 0 }
  const reported = new Set()
  for (const [file, slot] of Object.entries(report?.files ?? {})) {
    for (const mutant of slot?.mutants ?? []) {
      const key = mutantKey(file, mutant)
      if (reported.has(key)) throw new Error(`the report lists mutant ${key} twice`)
      reported.add(key)
      if (STRYKER_DETECTED.includes(mutant.status)) stryker.detected++
      if (STRYKER_DETECTED.includes(mutant.status) || STRYKER_UNDETECTED.includes(mutant.status)) stryker.valid++
      if (scope !== undefined && !scope.has(key)) {
        counts.extra++
        continue
      }
      counts[STATUS_COUNTS[mutant.status] ?? "other"]++
      let detected = mutant.status === "Killed"
      if (detected && flakyOnly.has(key)) {
        kills.unconfirmed++
        detected = false
      }
      if (mutant.status === "Timeout") {
        if (isHitLimit(mutant)) {
          timeouts.hitLimit++
          detected = true
        } else {
          timeouts.timeBased++
          if (confirmed.has(key)) {
            timeouts.confirmed++
            detected = true
          }
        }
      }
      if (detected) counts.detected++
      else if (equivalents.has(key)) {
        counts.equivalent++
        continue
      }
      counts.total++
    }
  }
  for (const key of scope ?? []) {
    if (reported.has(key)) continue
    if (equivalents.has(key)) {
      counts.equivalent++
      continue
    }
    counts.missing++
    counts.total++
  }
  const percent = (part, whole) => (whole === 0 ? null : (part / whole) * 100)
  return { standard: percent(stryker.detected, stryker.valid), strict: percent(counts.detected, counts.total), stryker, counts, timeouts, kills }
}

/** A score as printed and cited: two decimals, or `n/a` for a null score (an empty denominator). */
export const formatScore = (score) => (score === null ? "n/a" : score.toFixed(2))

/** The modes of TSL_MUTATION: unset = consistency only; `pr` = the files a branch changed; `nightly` = every package. */
export const MODES = ["", "pr", "nightly"]

const SOURCE = /^packages\/([a-z]+)\/src\/.+\.ts$/

/**
 * The PR-scoped run's input: the changed paths grouped by measured package, keeping only TypeScript sources of a
 * measured package (no declaration files) that still exist. Order inside a package follows the input.
 */
export function mutatedByPackage(changedPaths, exists = existsSync) {
  const groups = new Map()
  for (const file of changedPaths) {
    const match = SOURCE.exec(file)
    if (match === null || file.endsWith(".d.ts") || !PACKAGES.includes(match[1]) || !exists(file)) continue
    groups.set(match[1], [...(groups.get(match[1]) ?? []), file])
  }
  return groups
}

const testFilesOf = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".test.ts"))
        .map((entry) => path.join(entry.parentPath, entry.name))
    : []

/**
 * The spellings of a test title as a whole string literal: double-quoted, single-quoted or a template literal
 * without substitutions, each with its quote, its backslashes (and, for a template, `${`) escaped.
 */
export function titleLiterals(title) {
  const escaped = (quote) => title.replace(/\\/g, "\\\\").replaceAll(quote, `\\${quote}`)
  return [JSON.stringify(title), `'${escaped("'")}'`, `\`${escaped("`").replaceAll("${", "\\${")}\``]
}

/**
 * Every reason the committed gate data is inconsistent (empty when it is consistent):
 * - the profile table (PROFILES unless a test passes another) is consistent (profileFailures): the iterate and audit
 *   profiles only, each with one entry per measured package;
 * - stryker.config.skip.json lists exactly the measured packages, each with an array of names;
 * - every skipped test name ("describe > … > test", the exact full name stryker.config.vitest.mjs leaves out) still
 *   names a test of that package: one of the package's test files (`*.test.ts`) contains every segment of the name
 *   as a whole string literal (titleLiterals). A renamed, truncated or deleted test or describe block would otherwise
 *   leave an entry that silently skips nothing.
 *   What is not checked: that the segments nest in that order, or that the literal is a describe/it title.
 */
export function consistencyFailures(root, profiles = PROFILES) {
  const failures = profileFailures(profiles)
  const skipFile = path.join(root, "stryker.config.skip.json")
  if (!existsSync(skipFile)) return [...failures, "stryker.config.skip.json is missing"]
  let skip
  try {
    skip = JSON.parse(readFileSync(skipFile, "utf8"))
  } catch (error) {
    return [...failures, `stryker.config.skip.json does not parse: ${error.message}`]
  }
  const keys = Object.keys(skip).sort()
  if (JSON.stringify(keys) !== JSON.stringify([...PACKAGES].sort())) {
    failures.push(`stryker.config.skip.json lists ${keys.join(", ") || "no package"}; expected exactly ${PACKAGES.join(", ")}`)
  }
  for (const pkg of PACKAGES) {
    const names = skip[pkg]
    if (names === undefined) continue
    if (!Array.isArray(names) || names.some((name) => typeof name !== "string")) {
      failures.push(`stryker.config.skip.json: ${pkg} is not an array of test names`)
      continue
    }
    const texts = testFilesOf(path.join(root, "packages", pkg, "test")).map((file) => readFileSync(file, "utf8"))
    for (const name of names) {
      const segments = name.split(" > ").map(titleLiterals)
      const defines = (text) => segments.every((spellings) => spellings.some((spelling) => text.includes(spelling)))
      if (!texts.some(defines)) failures.push(`stryker.config.skip.json: ${pkg} skips "${name}", which no test of packages/${pkg}/test defines`)
    }
  }
  return failures
}
