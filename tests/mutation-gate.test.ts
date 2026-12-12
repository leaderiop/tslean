/**
 * T-P2-16 (DoD 45): the mutation gate's pure rules, from stryker.config.gate.mjs, and (T-P2-70) the step
 * scripts/check-steps/65-mutation.mjs run with a fake Stryker run, and (T-P2-100) the audit profile's table, phases
 * and verifier with fake runs. It starts no Stryker run; one test runs `git rev-parse HEAD`, and the file is in
 * SPAWNING_TESTS (rule (d) of tests/vitest-projects.test.ts is static).
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  BREAK,
  DEFAULT_PROFILE,
  HIT_LIMIT_REASON,
  MODES,
  PACKAGES,
  PROFILES,
  RECONFIRM_PHASE,
  STATIC_REASON,
  consistencyFailures,
  formatScore,
  fullDenominatorScore,
  ignoreStaticOf,
  mutatedByPackage,
  profileFailures,
  reportPath,
  staticIgnored,
  titleLiterals,
} from "../stryker.config.gate.mjs"
import { canonicalJson, mutantKey } from "../scripts/mutation-enumerate.mjs"
import { REGISTER_PATH } from "../scripts/mutation-equivalents.mjs"
import { enumerations, run as runStep, scoreLines, strykerEnv } from "../scripts/check-steps/65-mutation.mjs"
import { EVIDENCE_FORMAT, auditRuns, auditTargets, manifestOf, mergeReports, reconfirmTimeouts, resultPhases, verify, workerEnv } from "../scripts/mutation-ledger.mjs"

const roots: string[] = []
afterEach(() => {
  vi.unstubAllEnvs()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

/**
 * A throwaway repository root with a skip list, one test file per package (`packages/<pkg>/test/nested/a.test.ts`)
 * and any other files, keyed by their path from the root.
 */
const fixtureRoot = (skip: unknown, tests: Record<string, string> = {}, files: Record<string, string> = {}): string => {
  const root = mkdtempSync(path.join(tmpdir(), "mutation-gate-"))
  roots.push(root)
  if (skip !== undefined) writeFileSync(path.join(root, "stryker.config.skip.json"), typeof skip === "string" ? skip : JSON.stringify(skip))
  // Every fixture root carries the committed, empty equivalence register step 65 validates (T-P2-109).
  const all = {
    [REGISTER_PATH]: canonicalJson({ entries: [] }),
    ...Object.fromEntries(Object.entries(tests).map(([pkg, text]) => [`packages/${pkg}/test/nested/a.test.ts`, text])),
    ...files,
  }
  for (const [file, text] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  return root
}

/** The error consistencyFailures reports for a skipped name no test defines. */
const undefinedName = (pkg: string, name: string): string =>
  `stryker.config.skip.json: ${pkg} skips "${name}", which no test of packages/${pkg}/test defines`

describe("the mutation gate (T-P2-16, DoD 45)", () => {
  it("measures tsir, front and translate at a break threshold of 80, with modes unset | pr | nightly", () => {
    expect(PACKAGES).toEqual(["tsir", "front", "translate"])
    expect(BREAK).toBe(80)
    expect(MODES).toEqual(["", "pr", "nightly"])
  })

  it("the PR-scoped run mutates only existing TypeScript sources of a measured package, grouped by package", () => {
    const exists = (file: string): boolean => !file.includes("deleted")
    const groups = mutatedByPackage(
      [
        "packages/front/src/lower.ts",
        "packages/front/test/lower.test.ts",
        "packages/tsir/src/types.d.ts",
        "packages/smt/src/encode.ts",
        "packages/translate/src/deleted.ts",
        "packages/translate/src/emit/expr.ts",
        "packages/front/src/registry/effect.ts",
        "packages/front/src/README.md",
        "scripts/check-steps/65-mutation.mjs",
      ],
      exists,
    )
    expect([...groups]).toEqual([
      ["front", ["packages/front/src/lower.ts", "packages/front/src/registry/effect.ts"]],
      ["translate", ["packages/translate/src/emit/expr.ts"]],
    ])
    expect(mutatedByPackage(["packages/tsir/test/x.test.ts"], exists).size).toBe(0)
  })

  it("the committed skip list is consistent with the repository's tests", () => {
    expect(consistencyFailures(process.cwd())).toEqual([])
  })

  it("spells a title as a whole double-quoted, single-quoted or template literal, escaped", () => {
    expect(titleLiterals("plain")).toEqual(['"plain"', "'plain'", "`plain`"])
    expect(titleLiterals('a\\b "q" it\'s `t` ${x}')).toEqual([
      '"a\\\\b \\"q\\" it\'s `t` ${x}"',
      "'a\\\\b \"q\" it\\'s `t` ${x}'",
      '`a\\\\b "q" it\'s \\`t\\` \\${x}`',
    ])
  })

  it("accepts a skip list whose describe and test titles are string literals of one package test file", () => {
    const root = fixtureRoot(
      { tsir: ["outer > reads `x` once"], front: ['outer > says "hi"', "it's > a `tick`"], translate: ["a > b > c"] },
      {
        tsir: 'describe("outer", () => { it("reads `x` once", () => {}) })',
        front: "describe(`outer`, () => { it(\"says \\\"hi\\\"\", () => {}) }); describe('it\\'s', () => it(`a \\`tick\\``))",
        translate: "describe('a', () => describe(\"b\", () => it(`c`)))",
      },
    )
    expect(consistencyFailures(root)).toEqual([])
  })

  it("rejects a missing or unparsable skip list", () => {
    expect(consistencyFailures(fixtureRoot(undefined))).toEqual(["stryker.config.skip.json is missing"])
    expect(consistencyFailures(fixtureRoot("{ not json"))[0]).toMatch(/^stryker\.config\.skip\.json does not parse: /)
  })

  it("rejects a skip list that does not list exactly the measured packages", () => {
    expect(consistencyFailures(fixtureRoot({ tsir: [], front: [] }))).toEqual([
      "stryker.config.skip.json lists front, tsir; expected exactly tsir, front, translate",
    ])
    expect(consistencyFailures(fixtureRoot({ tsir: [], front: [], translate: [], smt: [] }))[0]).toMatch(/lists front, smt, translate, tsir;/)
  })

  it("rejects a package entry that is not an array of names", () => {
    expect(consistencyFailures(fixtureRoot({ tsir: "x", front: [1], translate: [] }))).toEqual([
      "stryker.config.skip.json: tsir is not an array of test names",
      "stryker.config.skip.json: front is not an array of test names",
    ])
  })

  it("rejects a skipped name that no test of that package defines (a renamed or deleted test)", () => {
    const kept = 'describe("d", () => { it("kept") })'
    const root = fixtureRoot({ tsir: ["d > kept"], front: ["d > renamed"], translate: ["d > kept"] }, { tsir: kept, front: kept })
    expect(consistencyFailures(root)).toEqual([undefinedName("front", "d > renamed"), undefinedName("translate", "d > kept")])
  })

  it("rejects a truncated title: the name must be a whole literal, not a substring of one", () => {
    const root = fixtureRoot(
      { tsir: ["d > every listed call still exist"], front: ["d > kept"], translate: ["d > ept"] },
      { tsir: 'describe("d", () => { it("every listed call still exists") })', front: 'describe("d", () => { it("kept") })', translate: 'describe("d", () => { it("kept") })' },
    )
    expect(consistencyFailures(root)).toEqual([undefinedName("tsir", "d > every listed call still exist"), undefinedName("translate", "d > ept")])
  })

  it("rejects a renamed describe block, or a name whose segments are split across test files", () => {
    const root = fixtureRoot(
      { tsir: ["old > kept"], front: ["d > kept"], translate: [] },
      { tsir: 'describe("new", () => { it("kept") })', front: 'describe("d", () => {})' },
      { "packages/front/test/b.test.ts": 'describe("e", () => { it("kept") })' },
    )
    expect(consistencyFailures(root)).toEqual([undefinedName("tsir", "old > kept"), undefinedName("front", "d > kept")])
  })

  it("reads only test files: a helper that spells the name does not define the test", () => {
    const root = fixtureRoot(
      { tsir: ["d > kept"], front: [], translate: [] },
      {},
      { "packages/tsir/test/helpers.ts": 'describe("d", () => { it("kept") })', "packages/tsir/test/notes.test.md": '"d" "kept"' },
    )
    expect(consistencyFailures(root)).toEqual([undefinedName("tsir", "d > kept")])
  })
})

/** stryker.config.mjs as Stryker loads it for one package (it reads TSL_STRYKER_PACKAGE at module load). */
const strykerConfigFor = async (pkg: string): Promise<Record<string, unknown>> => {
  vi.stubEnv("TSL_STRYKER_PACKAGE", pkg)
  vi.resetModules()
  return ((await import("../stryker.config.mjs")) as { default: Record<string, unknown> }).default
}

describe("incremental runs go through the exactness wrapper (T-P2-97, D-15 decision 7)", () => {
  it("TSL_STRYKER_INCREMENTAL unset: not incremental, the seed is the wrapper's incremental file", async () => {
    vi.stubEnv("TSL_STRYKER_INCREMENTAL", undefined)
    const { incrementalPath } = await import("../scripts/mutation-incremental.mjs")
    for (const pkg of PACKAGES) {
      const config = await strykerConfigFor(pkg)
      expect([pkg, config.incremental, config.incrementalFile]).toEqual([pkg, false, incrementalPath(pkg)])
    }
  })

  it("the incremental option is the wrapper's, for the package, its narrowing and the repository root", async () => {
    const calls: unknown[] = []
    vi.doMock("../scripts/mutation-incremental.mjs", async (importOriginal) => ({
      ...(await importOriginal<Record<string, unknown>>()),
      incrementalOption: (options: unknown) => {
        calls.push(options)
        return "decided"
      },
    }))
    try {
      vi.stubEnv("TSL_STRYKER_MUTATE", "packages/tsir/src/a.ts, packages/tsir/src/b.ts")
      const config = await strykerConfigFor("tsir")
      expect(config.incremental).toBe("decided")
      expect(calls).toEqual([{ root: path.resolve(import.meta.dirname, ".."), pkg: "tsir", narrowed: ["packages/tsir/src/a.ts", "packages/tsir/src/b.ts"] }])
    } finally {
      vi.doUnmock("../scripts/mutation-incremental.mjs")
    }
  })
})

describe("translate's score leaves static mutants out and counts them (T-P2-70)", () => {
  it("only translate's iterate run sets ignoreStatic, read from the one profile table", async () => {
    vi.stubEnv("TSL_STRYKER_PROFILE", undefined)
    vi.stubEnv("TSL_STRYKER_PHASE", undefined)
    expect(DEFAULT_PROFILE).toBe("iterate")
    for (const pkg of PACKAGES) {
      const config = await strykerConfigFor(pkg)
      expect([pkg, config.ignoreStatic]).toEqual([pkg, pkg === "translate"])
      // Stryker refuses ignoreStatic without per-test coverage (options-validator.js).
      expect(config.coverageAnalysis).toBe("perTest")
      expect(config.jsonReporter).toEqual({ fileName: reportPath(pkg) })
    }
  })

  it("counts the mutants a report marks Ignored for the ignoreStatic reason, and no other", () => {
    const mutant = (status: string, statusReason?: string) => ({ id: "1", mutatorName: "m", location: {}, status, statusReason })
    const report = {
      schemaVersion: "1",
      thresholds: { high: 90, low: 80 },
      files: {
        "packages/translate/src/print.ts": {
          language: "typescript",
          source: "",
          mutants: [mutant("Ignored", STATIC_REASON), mutant("Ignored", STATIC_REASON), mutant("Ignored", "Ignored by user comment"), mutant("Killed"), mutant("Survived", STATIC_REASON)],
        },
        "packages/translate/src/emit/expr.ts": { language: "typescript", source: "", mutants: [mutant("Ignored", STATIC_REASON)] },
      },
    }
    expect(staticIgnored(report)).toBe(3)
    expect(staticIgnored({ files: {} })).toBe(0)
    expect(staticIgnored({})).toBe(0)
  })

  it("STATIC_REASON is the reason the installed Stryker gives (an upgrade that rewords it fails here)", () => {
    const planner = path.join("node_modules", "@stryker-mutator", "core", "dist", "src", "mutants", "mutant-test-planner.js")
    expect(readFileSync(planner, "utf8")).toContain(`statusReason: '${STATIC_REASON}'`)
  })

  describe("check-step 65 prints both scores and breaks on the strict one (T-P2-70, T-P2-95)", () => {
    /** A report mutant on line `line` of `file`, with a status and an optional statusReason. */
    const at = (line: number, status: string, statusReason?: string) => ({
      id: String(line),
      mutatorName: "BooleanLiteral",
      replacement: "true",
      location: { start: { line, column: 1 }, end: { line, column: 5 } },
      status,
      ...(statusReason === undefined ? {} : { statusReason }),
    })
    const reportOf = (...statuses: [string, string?][]): string => JSON.stringify({ files: { "packages/x/src/a.ts": { mutants: statuses.map(([status, reason], i) => at(i + 1, status, reason)) } } })
    const times = (n: number, status: [string, string?]): [string, string?][] => Array.from({ length: n }, () => status)
    const allKilled = reportOf(...times(5, ["Killed"]))
    const writeReport = (root: string, pkg: string, text: string): void => {
      mkdirSync(path.dirname(path.join(root, reportPath(pkg))), { recursive: true })
      writeFileSync(path.join(root, reportPath(pkg)), text)
    }
    /** The step in nightly mode over a consistent fixture root, with a fake run per package; its status and output. */
    const nightly = (fake: (pkg: string, root: string) => number, before: (root: string) => void = () => {}) => {
      const root = fixtureRoot({ tsir: [], front: [], translate: [] })
      before(root)
      vi.stubEnv("TSL_MUTATION", "nightly")
      const log = vi.spyOn(console, "log").mockImplementation(() => {})
      const error = vi.spyOn(console, "error").mockImplementation(() => {})
      const calls: unknown[] = []
      try {
        const status = runStep({ root, runStryker: (pkg: string, files: unknown, at: string) => (calls.push([pkg, files, at === root]), fake(pkg, at)) })
        return { status, calls, out: log.mock.calls.map((c) => String(c[0])), err: error.mock.calls.map((c) => String(c[0])) }
      } finally {
        log.mockRestore()
        error.mockRestore()
      }
    }
    /** A fake run that writes `reports[pkg]` (all Killed by default) and exits with `codes[pkg]` (0 by default). */
    const writing =
      (reports: Record<string, string> = {}, codes: Record<string, number> = {}) =>
      (pkg: string, root: string): number => {
        writeReport(root, pkg, reports[pkg] ?? allKilled)
        return codes[pkg] ?? 0
      }

    it("prints both scores and the timeout split for every run, and the only-static count for translate", () => {
      // translate: 8 Killed and 2 static Ignored, so standard 100 and strict exactly the threshold, 80.
      const result = nightly(writing({ translate: reportOf(...times(8, ["Killed"]), ...times(2, ["Ignored", STATIC_REASON])) }))
      expect(result.calls).toEqual([["tsir", undefined, true], ["front", undefined, true], ["translate", undefined, true]])
      const report = "denominator: every mutant of the report"
      const noTimeouts = "0 hit limit (detected), 0 time-based (0 confirmed, detected; the rest undetected)"
      expect(result.out).toEqual([
        "mutation gate: tsir (all sources) exit 0",
        `mutation gate: tsir score: standard 100.00 % (5/5), strict full-denominator 100.00 % (5/5); ${report}`,
        `mutation gate: tsir timeouts: ${noTimeouts}`,
        "mutation gate: front (all sources) exit 0",
        `mutation gate: front score: standard 100.00 % (5/5), strict full-denominator 100.00 % (5/5); ${report}`,
        `mutation gate: front timeouts: ${noTimeouts}`,
        "mutation gate: translate (all sources) exit 0",
        `mutation gate: translate score: standard 100.00 % (8/8), strict full-denominator 80.00 % (8/10); ${report}`,
        `mutation gate: translate timeouts: ${noTimeouts}`,
        "mutation gate: translate left out 2 only-static mutant(s) (ignoreStatic, reported as Ignored; undetected in the strict score)",
      ])
      expect(result.err).toEqual([])
      expect(result.status).toBe(0)
    })

    it("cites the T-P2-74 area2 fixture as 88.91 standard and 87.59 strict, with 7 hit-limit and 1 time-based timeout", () => {
      const result = nightly(writing({ translate: JSON.stringify(area2Report()) }))
      expect(result.out.filter((line) => line.startsWith("mutation gate: translate "))).toEqual([
        "mutation gate: translate (all sources) exit 0",
        "mutation gate: translate score: standard 88.91 % (2204/2479), strict full-denominator 87.59 % (2203/2515); denominator: every mutant of the report",
        "mutation gate: translate timeouts: 7 hit limit (detected), 1 time-based (0 confirmed, detected; the rest undetected)",
        "mutation gate: translate left out 36 only-static mutant(s) (ignoreStatic, reported as Ignored; undetected in the strict score)",
      ])
      expect(result.status).toBe(0)
    })

    it("fails a package whose strict score is below the threshold, although Stryker passed on its standard score", () => {
      const low = reportOf(...times(7, ["Killed"]), ...times(2, ["Ignored", STATIC_REASON]), ["Timeout"])
      const result = nightly(writing({ front: low }))
      expect(result.out).toContain("mutation gate: front score: standard 100.00 % (8/8), strict full-denominator 70.00 % (7/10); denominator: every mutant of the report")
      expect(result.out).toContain("mutation gate: front timeouts: 0 hit limit (detected), 1 time-based (0 confirmed, detected; the rest undetected)")
      expect(result.err).toEqual(["mutation gate: front strict full-denominator score 70.00 % is below the break threshold 80"])
      expect(result.status).toBe(1)
    })

    it("a Hit-limit Timeout is detected in the step's strict score", () => {
      const result = nightly(writing({ tsir: reportOf(...times(7, ["Killed"]), ["Survived"], ["Timeout", "Hit limit reached (11/10)"], ["Timeout", "Hit limit reached (12/10)"]) }))
      expect(result.out).toContain("mutation gate: tsir score: standard 90.00 % (9/10), strict full-denominator 90.00 % (9/10); denominator: every mutant of the report")
      expect(result.out).toContain("mutation gate: tsir timeouts: 2 hit limit (detected), 0 time-based (0 confirmed, detected; the rest undetected)")
      expect(result.status).toBe(0)
    })

    it("an empty report scores n/a and does not break", () => {
      const result = nightly(writing({ tsir: JSON.stringify({ files: {} }) }))
      expect(result.out).toContain("mutation gate: tsir score: standard n/a % (0/0), strict full-denominator n/a % (0/0); denominator: every mutant of the report")
      expect(result.status).toBe(0)
    })

    it("fails when a run leaves no readable report, and never reads a previous run's report as its own", () => {
      const stale = (root: string): void => writeReport(root, "tsir", allKilled)
      const result = nightly((pkg, root) => (pkg === "tsir" ? 0 : writing()(pkg, root)), stale)
      expect(result.out.some((line) => line.startsWith("mutation gate: tsir score"))).toBe(false)
      expect(result.err).toHaveLength(1)
      expect(result.err[0]).toMatch(/^mutation gate: tsir report \.reports\/tmp\/stryker\/tsir\/mutation\.json is unreadable \(/)
      expect(result.status).toBe(1)

      const garbled = nightly(writing({ translate: "{" }))
      expect(garbled.err).toHaveLength(1)
      expect(garbled.status).toBe(1)
    })

    it("fails when a report cannot be scored (a mutant key listed twice)", () => {
      const twice = JSON.stringify({ files: { "packages/x/src/a.ts": { mutants: [at(1, "Killed"), at(1, "Killed")] } } })
      const result = nightly(writing({ front: twice }))
      expect(result.err).toHaveLength(1)
      expect(result.err[0]).toMatch(/^mutation gate: front report .* cannot be scored \(the report lists mutant .* twice\)$/)
      expect(result.status).toBe(1)
    })

    it("a failing run still fails the step after its scores are printed", () => {
      const result = nightly(writing({}, { translate: 1 }))
      expect(result.out.slice(-4, -2)).toEqual([
        "mutation gate: translate (all sources) exit 1",
        "mutation gate: translate score: standard 100.00 % (5/5), strict full-denominator 100.00 % (5/5); denominator: every mutant of the report",
      ])
      expect(result.err).toEqual([])
      expect(result.status).toBe(1)
    })

    it("prints the registered equivalents a score left out", () => {
      const register = [{ key: smallKey("3") }]
      expect(scoreLines("translate", fullDenominatorScore(small(), { register }), false)).toEqual([
        "mutation gate: translate score: standard 71.43 % (5/7), strict full-denominator 44.44 % (4/9); denominator: every mutant of the report, 1 registered equivalent (left out)",
        "mutation gate: translate timeouts: 1 hit limit (detected), 1 time-based (0 confirmed, detected; the rest undetected)",
      ])
    })

    it("runs Stryker with its break threshold at 0, so only the step's strict score breaks", () => {
      const iterate = { TSL_STRYKER_PROFILE: "iterate", TSL_STRYKER_PHASE: "A" }
      expect(strykerEnv("front", undefined, { TSL_STRYKER_MUTATE: "stale", KEEP: "1", TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "B" })).toEqual({ KEEP: "1", TSL_STRYKER_PACKAGE: "front", TSL_STRYKER_BREAK: "0", ...iterate })
      expect(strykerEnv("tsir", ["packages/tsir/src/a.ts", "packages/tsir/src/b.ts"], {})).toEqual({
        TSL_STRYKER_PACKAGE: "tsir",
        TSL_STRYKER_BREAK: "0",
        ...iterate,
        TSL_STRYKER_MUTATE: "packages/tsir/src/a.ts,packages/tsir/src/b.ts",
      })
    })

    describe("TSL_MUTATION_PLAN: the T-P2-94 enumeration as the denominator", () => {
      const planOf = (pkg: string, lines: number[]) => ({
        format: "tsl-mutation-plan/1",
        package: pkg,
        files: { "packages/x/src/a.ts": { mutants: lines.map((line) => ({ key: mutantKey("packages/x/src/a.ts", at(line, "Killed")) })) } },
      })
      const withPlans = (plans: Record<string, unknown>, spec: string) => (root: string) => {
        for (const [file, plan] of Object.entries(plans)) writeFileSync(path.join(root, file), typeof plan === "string" ? plan : JSON.stringify(plan))
        vi.stubEnv("TSL_MUTATION_PLAN", spec)
      }

      it("counts a mutant the enumeration lists and the report lacks as missing, and one outside it as extra", () => {
        // front's report has lines 1-5 Killed; its enumeration has lines 2-5 and 6-7.
        const result = nightly(writing(), withPlans({ "front.plan.json": planOf("front", [2, 3, 4, 5, 6, 7]) }, " front.plan.json , "))
        expect(result.out).toContain(
          "mutation gate: front score: standard 100.00 % (5/5), strict full-denominator 66.67 % (4/6); denominator: the T-P2-94 enumeration, 2 missing (undetected), 1 outside the enumeration (not scored)",
        )
        expect(result.out).toContain("mutation gate: tsir score: standard 100.00 % (5/5), strict full-denominator 100.00 % (5/5); denominator: every mutant of the report")
        expect(result.err).toEqual(["mutation gate: front strict full-denominator score 66.67 % is below the break threshold 80"])
        expect(result.status).toBe(1)
      })

      it("rejects an unreadable plan, a plan that is not an enumeration of a measured package, or two plans of one package", () => {
        const refused = (plans: Record<string, unknown>, spec: string) => {
          const result = nightly(writing(), withPlans(plans, spec))
          expect(result.calls).toEqual([])
          expect(result.status).toBe(2)
          expect(result.err).toHaveLength(1)
          return result.err[0]
        }
        expect(refused({}, "absent.json")).toMatch(/^mutation gate: TSL_MUTATION_PLAN: absent\.json is unreadable \(/)
        expect(refused({ "p.json": "{" }, "p.json")).toMatch(/^mutation gate: TSL_MUTATION_PLAN: p\.json is unreadable \(/)
        expect(refused({ "p.json": { ...planOf("front", [1]), format: "other" } }, "p.json")).toBe(
          "mutation gate: TSL_MUTATION_PLAN: p.json is not a tsl-mutation-plan/1 enumeration of tsir, front, translate",
        )
        expect(refused({ "p.json": planOf("smt", [1]) }, "p.json")).toMatch(/p\.json is not a tsl-mutation-plan\/1 enumeration/)
        expect(refused({ "a.json": planOf("tsir", [1]), "b.json": planOf("tsir", [2]) }, "a.json,b.json")).toBe("mutation gate: TSL_MUTATION_PLAN names two enumerations of tsir")
      })

      it("leaves the denominator alone when TSL_MUTATION_PLAN is unset or empty", () => {
        expect(enumerations("/nonexistent", "")).toEqual(new Map())
        expect(enumerations("/nonexistent", " , ")).toEqual(new Map())
      })
    })
  })
})

// ---------------------------------------------------------------------------------------------------------------
// T-P2-95 (D-15 decisions 8, 9, 10): the strict full-denominator score.

type FixtureMutant = { id: string; mutatorName: string; replacement?: string; location: { start: { line: number; column: number }; end: { line: number; column: number } }; status: string; statusReason?: string }
type FixtureReport = { files: Record<string, { mutants: FixtureMutant[] }> }

const fixture = <T,>(name: string): T => JSON.parse(readFileSync(path.join("tests", "fixtures", "mutation-gate", name), "utf8")) as T

/** The T-P2-74 area2 counts (tests/fixtures/mutation-gate/t-p2-74-area2.json) as a report, one mutant per line. */
const area2 = fixture<{ file: string; mutants: { status: string; statusReason?: string; count: number }[]; expected: Record<string, string | number> }>("t-p2-74-area2.json")
const area2Report = (): FixtureReport => {
  const mutants: FixtureMutant[] = []
  for (const group of area2.mutants) {
    for (let i = 0; i < group.count; i++) {
      const line = mutants.length + 1
      const mutant: FixtureMutant = { id: String(line), mutatorName: "BooleanLiteral", replacement: "true", location: { start: { line, column: 7 }, end: { line, column: 12 } }, status: group.status }
      if (group.statusReason !== undefined) mutant.statusReason = group.statusReason
      mutants.push(mutant)
    }
  }
  return { files: { [area2.file]: { mutants } } }
}
/** The key of the area2 report's only time-based Timeout. */
const area2TimeBased = (report: FixtureReport): string => {
  const [file, { mutants }] = Object.entries(report.files)[0]!
  const timeBased = mutants.filter((m) => m.status === "Timeout" && m.statusReason === undefined)
  expect(timeBased).toHaveLength(1)
  return mutantKey(file, timeBased[0]!)
}

/** tests/fixtures/mutation-gate/small-report.json: one mutant of every status, in two files. */
const small = (): FixtureReport => fixture<FixtureReport>("small-report.json")
const keysOf = (report: FixtureReport): string[] =>
  Object.entries(report.files).flatMap(([file, { mutants }]) => mutants.map((mutant) => mutantKey(file, mutant)))
const smallKey = (id: string): string => {
  for (const [file, { mutants }] of Object.entries(small().files)) for (const m of mutants) if (m.id === id) return mutantKey(file, m)
  throw new Error(`no mutant ${id}`)
}
const MISSING = "packages/translate/src/a.ts:20:7-20:12 BooleanLiteral \"true\""

describe("the strict full-denominator score (T-P2-95, D-15 decisions 8-10)", () => {
  it("the T-P2-74 area2 counts score 88.91 standard and 87.59 strict (2203/2515)", () => {
    const score = fullDenominatorScore(area2Report())
    expect(formatScore(score.standard)).toBe(area2.expected.standard)
    expect(formatScore(score.strict)).toBe(area2.expected.strict)
    expect([formatScore(score.standard), formatScore(score.strict)]).toEqual(["88.91", "87.59"])
    expect(score.counts).toMatchObject({ total: 2515, detected: 2203, killed: 2196, ignored: 36, noCoverage: 59, survived: 216, timeout: 8, missing: 0, extra: 0, equivalent: 0 })
    expect(score.timeouts).toEqual({ hitLimit: 7, timeBased: 1, confirmed: 0 })
    expect(score.stryker).toEqual({ detected: 2204, valid: 2479 })
  })

  it("the same score when the enumeration (T-P2-94) lists exactly the report's mutants", () => {
    const report = area2Report()
    const score = fullDenominatorScore(report, { enumerated: keysOf(report) })
    expect([formatScore(score.strict), score.counts.total, score.counts.detected]).toEqual(["87.59", 2515, 2203])
  })

  it("confirming the time-based timeout raises the strict score to 87.63 (2204/2515)", () => {
    const report = area2Report()
    const score = fullDenominatorScore(report, { confirmedTimeouts: [area2TimeBased(report)] })
    expect(formatScore(score.strict)).toBe("87.63")
    expect(formatScore(score.strict)).toBe(area2.expected.strictConfirmed)
    expect(score.counts.detected).toBe(2204)
    expect(score.timeouts).toEqual({ hitLimit: 7, timeBased: 1, confirmed: 1 })
    // Confirming does not move Stryker's standard score, which already counts every Timeout.
    expect(formatScore(score.standard)).toBe("88.91")
  })

  it("a confirmation counts only for a time-based Timeout: a Hit-limit, Survived or unknown key changes nothing", () => {
    const base = fullDenominatorScore(small())
    const score = fullDenominatorScore(small(), { confirmedTimeouts: [smallKey("5"), smallKey("3"), MISSING] })
    expect(score.strict).toBe(base.strict)
    expect(score.timeouts.confirmed).toBe(0)
  })

  it("splits Timeouts by statusReason: Hit limit reached is detected, a time-based one is not until confirmed", () => {
    const score = fullDenominatorScore(small())
    expect(score.timeouts).toEqual({ hitLimit: 1, timeBased: 1, confirmed: 0 })
    // Killed 1, 2, 10 and the Hit-limit Timeout 5 are detected; everything else is undetected, over all 10.
    expect(score.counts).toEqual({
      total: 10,
      detected: 4,
      killed: 3,
      survived: 1,
      noCoverage: 1,
      timeout: 2,
      ignored: 1,
      compileError: 1,
      runtimeError: 1,
      other: 0,
      missing: 0,
      extra: 0,
      equivalent: 0,
    })
    expect(score.strict).toBe(40)
    // Stryker's standard score: (Killed + Timeout) / (Killed + Timeout + Survived + NoCoverage) = 5 / 7.
    expect(score.standard).toBeCloseTo((5 / 7) * 100, 10)
    expect(fullDenominatorScore(small(), { confirmedTimeouts: [smallKey("6")] }).strict).toBe(50)
  })

  it("a mutant enumerated but absent from the report counts as undetected", () => {
    const score = fullDenominatorScore(small(), { enumerated: [...keysOf(small()), MISSING] })
    expect(score.counts.missing).toBe(1)
    expect(score.counts.total).toBe(11)
    expect(score.counts.detected).toBe(4)
    expect(formatScore(score.strict)).toBe("36.36")
  })

  it("takes the enumeration as a T-P2-94 plan (tsl-mutation-plan/1) as well as a list of keys", () => {
    const plan = { format: "tsl-mutation-plan/1", files: { "packages/translate/src/a.ts": { mutants: [...keysOf(small()), MISSING].map((key) => ({ key })) } } }
    expect(fullDenominatorScore(small(), { enumerated: plan }).counts).toMatchObject({ total: 11, missing: 1, detected: 4 })
  })

  it("the enumeration is the denominator: a report mutant outside it is counted as extra and scores nothing", () => {
    const onlyA = keysOf(small()).filter((key) => key.startsWith("packages/translate/src/a.ts:"))
    const score = fullDenominatorScore(small(), { enumerated: onlyA })
    expect(score.counts).toMatchObject({ total: 9, detected: 3, killed: 2, extra: 1, missing: 0 })
    expect(formatScore(score.strict)).toBe("33.33")
    // Stryker's standard score stays the whole report's.
    expect([score.stryker, score.standard]).toEqual([{ detected: 5, valid: 7 }, fullDenominatorScore(small()).standard])
  })

  it("rejects an enumeration or a report that lists a mutant key twice (D-15 merges evidence by key)", () => {
    expect(() => fullDenominatorScore(small(), { enumerated: [MISSING, MISSING] })).toThrow(/enumeration lists .* twice/)
    const report = small()
    report.files["packages/translate/src/a.ts"]!.mutants.push({ ...report.files["packages/translate/src/a.ts"]!.mutants[0]!, id: "99" })
    expect(() => fullDenominatorScore(report)).toThrow(/report lists .* twice/)
  })

  it("an equivalent leaves the denominator only as an entry of the register, and only while undetected", () => {
    expect(fullDenominatorScore(small(), {}).strict).toBe(40)
    expect(fullDenominatorScore(small(), { register: [] }).strict).toBe(40)
    const survived = fullDenominatorScore(small(), { register: [{ key: smallKey("3") }] })
    expect([survived.counts.total, survived.counts.equivalent, formatScore(survived.strict)]).toEqual([9, 1, "44.44"])
    const missing = fullDenominatorScore(small(), { enumerated: [...keysOf(small()), MISSING], register: [MISSING] })
    expect([missing.counts.total, missing.counts.missing, missing.counts.equivalent, missing.strict]).toEqual([10, 0, 1, 40])
    const killed = fullDenominatorScore(small(), { register: [{ key: smallKey("1") }] })
    expect([killed.counts.total, killed.counts.equivalent, killed.strict]).toEqual([10, 0, 40])
    // The register does not touch Stryker's standard score.
    expect(survived.standard).toBe(fullDenominatorScore(small()).standard)
  })

  it("counts a status it does not know (Pending) as other: undetected, and outside Stryker's denominator", () => {
    const report = small()
    report.files["packages/translate/src/b.ts"]!.mutants.push({ ...report.files["packages/translate/src/b.ts"]!.mutants[0]!, id: "11", location: { start: { line: 2, column: 7 }, end: { line: 2, column: 12 } }, status: "Pending" })
    const score = fullDenominatorScore(report)
    expect([score.counts.other, score.counts.total, score.counts.detected, score.stryker]).toEqual([1, 11, 4, { detected: 5, valid: 7 }])
  })

  it("scores an empty report as null, not 0 or NaN, and formats null as n/a", () => {
    const score = fullDenominatorScore({ files: {} })
    expect([score.standard, score.strict, score.counts.total]).toEqual([null, null, 0])
    expect(fullDenominatorScore({}).counts.total).toBe(0)
    expect(formatScore(null)).toBe("n/a")
    expect(formatScore(87.594)).toBe("87.59")
  })

  it("HIT_LIMIT_REASON is the reason prefix the installed Stryker gives (an upgrade that rewords it fails here)", () => {
    const helpers = path.join(realpathSync(path.join("node_modules", "@stryker-mutator", "core")), "..", "api", "dist", "src", "test-runner", "run-result-helpers.js")
    expect(readFileSync(helpers, "utf8")).toContain(`reason: \`${HIT_LIMIT_REASON} (`)
  })
})

describe("the audit profile: iterate and audit, Phases A, B and C (T-P2-100, D-15 decision 8)", () => {
  type Json = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
  const table = (): Json => clone(PROFILES)

  describe("the profile table", () => {
    it("has the iterate and audit profiles, one entry per measured package, Phase A shared (T-P2-70's behaviour is iterate)", () => {
      expect(Object.keys(PROFILES)).toEqual(["iterate", "audit"])
      expect(PROFILES.iterate).toEqual({ attestation: false, phases: ["A"], packages: { tsir: { ignoreStatic: false }, front: { ignoreStatic: false }, translate: { ignoreStatic: true } } })
      expect(PROFILES.audit).toEqual({ attestation: true, phases: ["A", "B", "C"], packages: PROFILES.iterate.packages })
      expect(profileFailures(PROFILES)).toEqual([])
      expect(Object.isFrozen(PROFILES) && Object.isFrozen(PROFILES.audit.packages.translate)).toBe(true)
    })

    it("rejects an unknown profile, a missing one, and a table that is not one", () => {
      expect(profileFailures({ ...table(), fast: table().iterate })).toEqual(['PROFILES has an unknown profile "fast" (known: iterate, audit)'])
      const { audit: _audit, ...withoutAudit } = table()
      expect(profileFailures(withoutAudit)).toEqual(['PROFILES has no "audit" profile'])
      expect(profileFailures(["iterate"])).toEqual(["PROFILES is not a table of profiles"])
      expect(profileFailures(null)).toEqual(["PROFILES is not a table of profiles"])
    })

    it("rejects a missing, unknown or malformed package entry in any profile", () => {
      const missing = table()
      delete missing.audit.packages.front
      expect(profileFailures(missing)).toEqual(['PROFILES.audit has no entry for the measured package "front"'])
      const extra = table()
      extra.iterate.packages.smt = { ignoreStatic: false }
      expect(profileFailures(extra)).toEqual(['PROFILES.iterate has an entry for "smt", which is not a measured package (tsir, front, translate)'])
      const malformed = table()
      malformed.iterate.packages.tsir = { ignoreStatic: "no" }
      expect(profileFailures(malformed)).toEqual(["PROFILES.iterate.packages.tsir.ignoreStatic is not a boolean"])
      const noPackages = table()
      noPackages.audit.packages = ["tsir"]
      expect(profileFailures(noPackages)).toEqual(["PROFILES.audit.packages is not a table of packages"])
    })

    it("rejects a profile whose phases or attestation flag differ, and an audit Phase A that is not the iterate run", () => {
      const phases = table()
      phases.audit.phases = ["A", "B"]
      phases.iterate.attestation = true
      expect(profileFailures(phases)).toEqual(["PROFILES.iterate.attestation is true, not false", 'PROFILES.audit.phases is ["A","B"], not ["A","B","C"]'])
      const drift = table()
      drift.audit.packages.translate.ignoreStatic = false
      expect(profileFailures(drift)).toEqual(['PROFILES.audit Phase A of "translate" sets ignoreStatic false, not the iterate run\'s true'])
    })

    it("the consistency check (step 65, every pnpm check) reports a bad profile table with the skip list's failures", () => {
      const consistent = fixtureRoot({ tsir: [], front: [], translate: [] })
      expect(consistencyFailures(consistent)).toEqual([])
      const missing = table()
      delete missing.iterate.packages.translate
      expect(consistencyFailures(consistent, missing)).toEqual(['PROFILES.iterate has no entry for the measured package "translate"'])
      expect(consistencyFailures(fixtureRoot(undefined), { ...table(), nightly: {} })).toEqual(['PROFILES has an unknown profile "nightly" (known: iterate, audit)', "stryker.config.skip.json is missing"])
    })

    it("ignoreStaticOf: Phase A reads the table, Phases B and C and the re-confirmation run with full activation", () => {
      for (const pkg of PACKAGES) {
        expect([pkg, ignoreStaticOf(pkg)]).toEqual([pkg, pkg === "translate"])
        expect([pkg, ignoreStaticOf(pkg, { profile: "audit", phase: "A" })]).toEqual([pkg, pkg === "translate"])
        for (const phase of ["B", "C", RECONFIRM_PHASE]) expect([pkg, phase, ignoreStaticOf(pkg, { profile: "audit", phase })]).toEqual([pkg, phase, false])
      }
    })

    it("ignoreStaticOf rejects an unknown profile or package, a phase the profile lacks, and re-confirmation outside the audit", () => {
      expect(() => ignoreStaticOf("translate", { profile: "fast" })).toThrow('unknown mutation profile "fast" (known: iterate, audit)')
      expect(() => ignoreStaticOf("translate", { profile: "toString" })).toThrow(/unknown mutation profile "toString"/)
      expect(() => ignoreStaticOf("smt")).toThrow('the iterate profile has no entry for package "smt"')
      expect(() => ignoreStaticOf("translate", { phase: "B" })).toThrow('the iterate profile has no phase "B" (its phases: A)')
      expect(() => ignoreStaticOf("translate", { profile: "audit", phase: "D" })).toThrow('the audit profile has no phase "D" (its phases: A, B, C)')
      expect(() => ignoreStaticOf("translate", { phase: RECONFIRM_PHASE })).toThrow(/the iterate profile has no reconfirm stage/)
    })

    it("stryker.config.mjs takes ignoreStatic from TSL_STRYKER_PROFILE and TSL_STRYKER_PHASE, and fails on an unknown profile", async () => {
      vi.stubEnv("TSL_STRYKER_PROFILE", "audit")
      for (const [phase, expected] of [["A", true], ["B", false], ["C", false], [RECONFIRM_PHASE, false]] as const) {
        vi.stubEnv("TSL_STRYKER_PHASE", phase)
        expect([phase, (await strykerConfigFor("translate")).ignoreStatic]).toEqual([phase, expected])
      }
      vi.stubEnv("TSL_STRYKER_PHASE", "B")
      expect((await strykerConfigFor("tsir")).ignoreStatic).toBe(false)
      vi.stubEnv("TSL_STRYKER_PROFILE", "fast")
      await expect(strykerConfigFor("translate")).rejects.toThrow(/unknown mutation profile "fast"/)
      vi.stubEnv("TSL_STRYKER_PROFILE", "iterate")
      await expect(strykerConfigFor("translate")).rejects.toThrow(/the iterate profile has no phase "B"/)
    })

    it("the ledger's worker takes the profile and phase only from the run, never from the caller's shell", () => {
      expect(workerEnv({ K: "1", TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "B" })).toEqual({ K: "1" })
      expect(workerEnv({ TSL_STRYKER_PHASE: "B" }, { TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "C" })).toEqual({ TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: "C" })
    })
  })

  // A synthetic package `demo` at commit C: one source file, one test file, and reports shaped like Stryker's.
  const C = "c".repeat(40)
  const FILE = "packages/demo/src/a.ts"
  const TEST_FILE = "packages/demo/test/a.test.ts"
  const SOURCE = "export const a = 1\n".repeat(10)
  const TEST_SOURCE = 'it("t", () => {})\n'
  const FULL = ["packages/demo/src/**/*.ts"]
  const VERSIONS = { stryker: "10.1.1", node: "v26.13.0" }
  const readSource = (commit: string, file: string): string | null => (commit !== C ? null : file === FILE ? SOURCE : file === TEST_FILE ? TEST_SOURCE : null)
  const verifyOptions = { readSource, fullScope: () => FULL, inputHash: () => "h".repeat(64) }

  /** A report mutant on line `line`; `static` marks it static (covered at module load). */
  const mutant = (line: number, status: string, extra: Json = {}): Json => ({
    id: `m${line}`,
    mutatorName: "BooleanLiteral",
    replacement: "true",
    location: { start: { line, column: 1 }, end: { line, column: 5 } },
    status,
    ...(status === "Killed" ? { killedBy: ["t1"] } : {}),
    coveredBy: ["t1"],
    ...extra,
  })
  const keyOf = (line: number): string => `${FILE}:${line}:1-${line}:5 BooleanLiteral "true"`
  const reportOf = (mutants: Json[], config: Json): Json => ({
    schemaVersion: "2",
    thresholds: { high: 80, low: 60 },
    framework: { name: "StrykerJS", version: VERSIONS.stryker },
    config: { mutate: FULL, incremental: false, ...config },
    files: { [FILE]: { language: "typescript", source: SOURCE, mutants } },
    testFiles: { [TEST_FILE]: { source: TEST_SOURCE, tests: [{ id: "t1", name: "t", location: { start: { line: 1, column: 1 } } }] } },
  })
  const replace = (mutants: Json[], line: number, next: Json): Json[] => mutants.map((m) => (m.id === `m${line}` ? next : m))

  // Phase A of translate's audit (ignoreStatic on): line 1 runtime-only Killed, line 2 only-static (Ignored), line 3
  // hybrid Killed, line 4 hybrid Survived (stays a survivor), line 5 hybrid Timeout (Hit limit), line 6 runtime-only Killed.
  const phaseAMutants = (): Json[] => [
    mutant(1, "Killed", { static: false }),
    mutant(2, "Ignored", { static: true, statusReason: STATIC_REASON, coveredBy: [] }),
    mutant(3, "Killed", { static: true }),
    mutant(4, "Survived", { static: true }),
    mutant(5, "Timeout", { static: true, statusReason: `${HIT_LIMIT_REASON} (101/100)` }),
    mutant(6, "Killed", { static: false }),
  ]
  const phaseA = (): Json => ({ id: "phase-A", phase: "A", kind: "cold", scope: "full", dryRun: "green", report: reportOf(phaseAMutants(), { ignoreStatic: true }) })
  /** Phase B: the seeded primitive re-ran the only-static mutant (line 2) with full activation; the rest is the seed. */
  const phaseB = (status = "Killed"): Json => ({
    id: "phase-B",
    phase: "B",
    kind: "seeded",
    scope: "full",
    dryRun: "green",
    seedFrom: ["phase-A"],
    targets: [keyOf(2)],
    executed: [keyOf(2)],
    report: reportOf(replace(phaseAMutants(), 2, mutant(2, status, { static: true, coveredBy: [] })), { ignoreStatic: false, incremental: true }),
  })
  /** Phase C: the hybrids Phase A reported Killed or Timeout (lines 3 and 5) re-run with full activation. */
  const phaseC = (line3 = "Killed"): Json => ({
    id: "phase-C",
    phase: "C",
    kind: "seeded",
    scope: "full",
    dryRun: "green",
    seedFrom: ["phase-A", "phase-B"],
    targets: [keyOf(3), keyOf(5)],
    executed: [keyOf(3), keyOf(5)],
    report: reportOf(replace(replace(phaseAMutants(), 2, mutant(2, "Killed", { static: true, coveredBy: [] })), 3, mutant(3, line3, { static: true })), { ignoreStatic: false, incremental: true }),
  })
  const evidenceOf = (runs: Json[], extra: Json = {}): Json => ({
    format: EVIDENCE_FORMAT,
    package: "demo",
    commit: C,
    profile: "audit",
    versions: VERSIONS,
    inputHash: "h".repeat(64),
    enumeration: { format: "tsl-mutation-plan/1", package: "demo", files: { [FILE]: { mutants: [1, 2, 3, 4, 5, 6].map((line) => ({ key: keyOf(line) })) } } },
    runs,
    ...extra,
  })
  const audit = (): Json => evidenceOf([phaseA(), phaseB(), phaseC()])
  const verifyOf = (evidence: Json) => verify(evidence, C, verifyOptions)
  const profileFailuresOf = (evidence: Json): string[] => verifyOf(evidence).failures.filter((failure: string) => failure.startsWith("profile: "))

  describe("the three phases and their merge", () => {
    it("auditTargets: Phase B = the only-static mutants, Phase C = the hybrids Phase A detected; survivors stay survivors", () => {
      expect(auditTargets(phaseA().report)).toEqual({ B: [keyOf(2)], C: [keyOf(3), keyOf(5)] })
      const userIgnored = reportOf([mutant(1, "Ignored", { static: true, statusReason: "Ignored by user comment" }), mutant(2, "NoCoverage", { static: true })], { ignoreStatic: true })
      expect(auditTargets(userIgnored)).toEqual({ B: [], C: [] })
    })

    it("an audit of A, B and C verifies green, merged by key: B measures the only-static mutant, C re-confirms the hybrids", () => {
      const result = verifyOf(audit())
      expect(result.failures).toEqual([])
      expect(result.verdict).toBe("green")
      const statuses = Object.fromEntries(result.merged.files[FILE].mutants.map((m: Json) => [m.id, m.status]))
      expect(statuses).toEqual({ [keyOf(1)]: "Killed", [keyOf(2)]: "Killed", [keyOf(3)]: "Killed", [keyOf(4)]: "Survived", [keyOf(5)]: "Timeout", [keyOf(6)]: "Killed" })
      // 5 detected of 6: nothing excluded (Phase A alone would have counted the only-static mutant undetected).
      expect([result.score.counts.detected, result.score.counts.total, result.score.counts.ignored]).toEqual([5, 6, 0])
    })

    it("a Phase C reversal replaces Phase A's kill, and a Phase B survivor counts undetected", () => {
      const reversed = verifyOf(evidenceOf([phaseA(), phaseB(), phaseC("Survived")]))
      expect(reversed.failures).toEqual([])
      expect([reversed.score.counts.detected, reversed.score.counts.survived, reversed.verdict]).toEqual([4, 2, "red"])
      const survivorB = verifyOf(evidenceOf([phaseA(), phaseB("Survived"), { ...phaseC(), report: reportOf(replace(phaseAMutants(), 2, mutant(2, "Survived", { static: true, coveredBy: [] })), { ignoreStatic: false, incremental: true }) }]))
      expect(survivorB.failures).toEqual([])
      expect(survivorB.score.counts.detected).toBe(4)
    })

    it("the manifest records the phase of every run and every result (a seeded run produces only what it executed)", () => {
      const evidence = audit()
      expect(resultPhases(evidence)).toEqual({
        runs: [{ id: "phase-A", phase: "A" }, { id: "phase-B", phase: "B" }, { id: "phase-C", phase: "C" }],
        results: { A: 3, B: 1, C: 2 },
        keys: { B: [keyOf(2)], C: [keyOf(3), keyOf(5)] },
      })
      const manifest = manifestOf(evidence, verifyOf(evidence), { reportSha256: "r", evidenceSha256: "e" }, "2026-12-12")
      expect(manifest.phases).toEqual(resultPhases(evidence))
      // A run with no recorded phase is Phase A, and the re-confirmation run is its own stage.
      const legacy = evidenceOf([{ ...phaseA(), phase: undefined }, { ...phaseB(), phase: undefined, id: "r" }], { reconfirmation: { run: "r" } })
      expect(resultPhases(legacy).runs).toEqual([{ id: "phase-A", phase: "A" }, { id: "r", phase: RECONFIRM_PHASE }])
      expect(resultPhases(legacy).results).toEqual({ A: 5, [RECONFIRM_PHASE]: 1 })
    })

    it("auditRuns: Phase A cold, then B and C through the seeded primitive at full scope, ignoreStatic off, each seeded from every earlier run", async () => {
      const calls: Json[] = []
      // The fakes return runs without a phase: auditRuns stamps it.
      const unphased = (run: Json): Json => ({ ...run, phase: undefined })
      const cold = async (options: Json) => (calls.push({ run: "cold", ...options }), unphased({ ...phaseA(), id: options.id }))
      const seeded = async (seed: Json, targets: string[], options: Json) => {
        calls.push({ run: "seeded", seed: mergeReports([seed]).files[FILE].mutants.map((m: Json) => `${m.id.split(":")[1]} ${m.status}`), targets, ...options })
        return unphased(options.id === "phase-B" ? phaseB() : phaseC())
      }
      const runs = await auditRuns({ root: "/r", configFile: "c.mjs", env: { TSL_STRYKER_PACKAGE: "translate" }, cold, seeded })
      expect(runs.map((run: Json) => [run.id, run.phase])).toEqual([["phase-A", "A"], ["phase-B", "B"], ["phase-C", "C"]])
      const env = (phase: string) => ({ TSL_STRYKER_PACKAGE: "translate", TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: phase })
      // The seed of Phase C carries Phase B's result for the only-static mutant (line 2 Killed, not Ignored).
      expect(calls).toEqual([
        { run: "cold", root: "/r", configFile: "c.mjs", id: "phase-A", env: env("A") },
        { run: "seeded", seed: ["1 Killed", "2 Ignored", "3 Killed", "4 Survived", "5 Timeout", "6 Killed"], targets: [keyOf(2)], root: "/r", configFile: "c.mjs", id: "phase-B", seedFrom: ["phase-A"], env: env("B") },
        { run: "seeded", seed: ["1 Killed", "2 Killed", "3 Killed", "4 Survived", "5 Timeout", "6 Killed"], targets: [keyOf(3), keyOf(5)], root: "/r", configFile: "c.mjs", id: "phase-C", seedFrom: ["phase-A", "phase-B"], env: env("C") },
      ])
      expect(verifyOf(evidenceOf(runs)).verdict).toBe("green")
    })

    it("auditRuns: a Phase A without ignoreStatic (tsir, front) is the whole audit; an empty phase is not run", async () => {
      const seededCalls: string[] = []
      const seeded = async (_seed: Json, _targets: string[], options: Json) => (seededCalls.push(options.id), phaseC())
      const full = { ...phaseA(), report: reportOf([mutant(1, "Killed", { static: true })], { ignoreStatic: false }) }
      expect((await auditRuns({ cold: async () => full, seeded })).length).toBe(1)
      const noStatic = { ...phaseA(), report: reportOf([mutant(3, "Killed", { static: true })], { ignoreStatic: true }) }
      expect((await auditRuns({ cold: async () => noStatic, seeded })).length).toBe(2)
      expect(seededCalls).toEqual(["phase-C"])
    })
  })

  it("the timeout re-confirmation after Phase C runs as the audit's reconfirm stage, with full activation", async () => {
    // reconfirmTimeouts runs at the checked-out commit: this repository's HEAD (one `git rev-parse`).
    const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
    const timedOut = phaseC()
    timedOut.report = reportOf(replace(timedOut.report.files[FILE].mutants, 6, mutant(6, "Timeout", { static: false, killedBy: undefined })), { ignoreStatic: false, incremental: true })
    const calls: Json[] = []
    const seeded = async (_seed: Json, targets: string[], options: Json) => (calls.push({ targets, ...options }), { id: options.id })
    const evidence = { ...evidenceOf([phaseA(), phaseB(), timedOut]), commit: head }
    const out = await reconfirmTimeouts(evidence, { root: process.cwd(), env: { TSL_STRYKER_PACKAGE: "translate" }, seeded, sampleLoad: () => 0 })
    expect(calls).toEqual([
      expect.objectContaining({ targets: [keyOf(6)], seedFrom: ["phase-A", "phase-B", "phase-C"], env: { TSL_STRYKER_PACKAGE: "translate", TSL_STRYKER_PROFILE: "audit", TSL_STRYKER_PHASE: RECONFIRM_PHASE } }),
    ])
    expect(out.runs.map((run: Json) => run.phase)).toEqual(["A", "B", "C", RECONFIRM_PHASE])
  })

  describe("the verifier accepts only the audit profile", () => {
    it("rejects an iterate report as an attestation, whatever its phases", () => {
      expect(profileFailuresOf(evidenceOf([phaseA(), phaseB(), phaseC()], { profile: "iterate" }))).toEqual(['profile: profile "iterate" is recorded, and only an audit profile is an attestation'])
      expect(verifyOf(evidenceOf([phaseA(), phaseB(), phaseC()], { profile: "iterate" })).verdict).toBe("refused")
    })

    it("rejects an ignoreStatic run not recorded as Phase A, and an ignoreStatic Phase A without its Phases B and C", () => {
      expect(profileFailuresOf(evidenceOf([{ ...phaseA(), phase: undefined }]))).toEqual([
        "profile: run phase-A set ignoreStatic (the iterate profile), which no attestation accepts",
        `profile: Phase B is missing: 1 only-static mutant(s) of the ignoreStatic Phase A are not re-measured with full activation: ${keyOf(2)}`,
        `profile: Phase C is missing: 2 hybrid mutant(s) Phase A reported Killed or Timeout of the ignoreStatic Phase A are not re-measured with full activation: ${keyOf(3)}; ${keyOf(5)}`,
        `profile: 1 merged mutant(s) are still Ignored for the ignoreStatic reason (an audit excludes nothing): ${keyOf(2)}`,
      ])
      const noC = profileFailuresOf(evidenceOf([phaseA(), phaseB()]))
      expect(noC).toEqual([`profile: Phase C is missing: 2 hybrid mutant(s) Phase A reported Killed or Timeout of the ignoreStatic Phase A are not re-measured with full activation: ${keyOf(3)}; ${keyOf(5)}`])
      const staticB = phaseB()
      staticB.report.config.ignoreStatic = true
      expect(profileFailuresOf(evidenceOf([phaseA(), staticB, phaseC()]))).toEqual(["profile: run phase-B set ignoreStatic (the iterate profile), which no attestation accepts"])
    })

    it("rejects Phase B or C runs whose targets, seeds, kind or order are not the audit's", () => {
      const wrongTargets = { ...phaseC(), targets: [keyOf(3)], executed: [keyOf(3), keyOf(5)] }
      expect(profileFailuresOf(evidenceOf([phaseA(), phaseB(), wrongTargets]))).toEqual(["profile: the Phase C run phase-C targets 1 mutant(s), not the 2 hybrid mutant(s) Phase A reported Killed or Timeout of Phase A"])
      const survivorToo = { ...phaseC(), targets: [keyOf(3), keyOf(4), keyOf(5)], executed: [keyOf(3), keyOf(4), keyOf(5)] }
      expect(profileFailuresOf(evidenceOf([phaseA(), phaseB(), survivorToo]))).toEqual(["profile: the Phase C run phase-C targets 3 mutant(s), not the 2 hybrid mutant(s) Phase A reported Killed or Timeout of Phase A"])
      const seededFromA = { ...phaseC(), seedFrom: ["phase-A"], report: reportOf(phaseAMutants(), { ignoreStatic: false, incremental: true }) }
      // Seeded from Phase A alone, Phase C carries Phase A's Ignored result for the only-static mutant back over Phase B's.
      expect(profileFailuresOf(evidenceOf([phaseA(), phaseB(), seededFromA]))).toEqual([
        "profile: the Phase C run phase-C must be seeded from every earlier run, in order",
        `profile: 1 merged mutant(s) are still Ignored for the ignoreStatic reason (an audit excludes nothing): ${keyOf(2)}`,
      ])
      const coldB = { ...phaseB(), kind: "cold", report: { ...phaseB().report, config: { ...phaseB().report.config, incremental: false } } }
      expect(profileFailuresOf(evidenceOf([phaseA(), coldB, { ...phaseC() }]))).toEqual(["profile: the Phase B run phase-B must be a full-scope seeded run (the seeded primitive)"])
      // A seeded Phase B over an exact recorded shard (the scope clause accepts it: the shard equals the real mutate) is
      // still not an audit's Phase B: D-15 decision 8 runs Phases B and C at full scope.
      const shardB = { ...phaseB(), scope: [FILE], report: { ...phaseB().report, config: { ...phaseB().report.config, mutate: [FILE] } } }
      const shardEvidence = evidenceOf([phaseA(), shardB, { ...phaseC() }])
      expect(verifyOf(shardEvidence).failures.filter((failure: string) => failure.startsWith("scope: "))).toEqual([])
      expect(profileFailuresOf(shardEvidence)).toEqual(["profile: the Phase B run phase-B must be a full-scope seeded run (the seeded primitive)"])
      const swapped = evidenceOf([phaseA(), { ...phaseC(), seedFrom: ["phase-A"] }, { ...phaseB(), seedFrom: ["phase-A", "phase-C"] }])
      expect(profileFailuresOf(swapped)).toContain("profile: the runs are not in audit order (Phase A, then B, then C, then the re-confirmation): A, C, B")
      const twice = evidenceOf([phaseA(), phaseB(), { ...phaseB(), id: "phase-B2", seedFrom: ["phase-A", "phase-B"] }, { ...phaseC(), seedFrom: ["phase-A", "phase-B", "phase-B2"] }])
      expect(profileFailuresOf(twice)).toContain("profile: Phase B has 2 runs; an audit runs it once")
    })

    it("rejects Phases B or C after a Phase A that measured everything, a mixed Phase A, and an unknown or misplaced phase", () => {
      const fullA = { ...phaseA(), report: reportOf(phaseAMutants().map((m) => (m.status === "Ignored" ? mutant(2, "Killed", { static: true }) : m)), { ignoreStatic: false }) }
      // A full-activation Phase A (tsir, front) is a whole audit, its detected static mutants included.
      expect(profileFailuresOf(evidenceOf([fullA]))).toEqual([])
      expect(profileFailuresOf(evidenceOf([fullA, { ...phaseC(), seedFrom: ["phase-A"] }]))).toEqual(["profile: run phase-C is a Phase C run, but no Phase A run set ignoreStatic, so Phase A already measured every mutant with full activation"])
      const fill = { ...phaseA(), id: "fill", report: reportOf(phaseAMutants(), { ignoreStatic: false }) }
      expect(profileFailuresOf(evidenceOf([phaseA(), fill, { ...phaseB(), seedFrom: ["phase-A", "fill"] }, { ...phaseC(), seedFrom: ["phase-A", "fill", "phase-B"] }]))).toContain(
        "profile: Phase A mixes runs that set ignoreStatic (phase-A) with runs that did not",
      )
      expect(profileFailuresOf(evidenceOf([phaseA(), { ...phaseB(), phase: "D" }, phaseC()]))).toContain('profile: run phase-B records phase "D", not one of A, B, C, reconfirm')
      expect(profileFailuresOf(evidenceOf([phaseA(), phaseB(), { ...phaseC(), phase: RECONFIRM_PHASE }]))).toContain("profile: run phase-C records the reconfirm stage but is not the re-confirmation run")
    })

    it("rejects a merge that still holds an only-static mutant Ignored, even when Phase B claims to have run it", () => {
      const forged = phaseB()
      forged.report = reportOf(phaseAMutants(), { ignoreStatic: false, incremental: true })
      const evidence = evidenceOf([phaseA(), forged, { ...phaseC(), report: reportOf(replace(phaseAMutants(), 3, mutant(3, "Killed", { static: true })), { ignoreStatic: false, incremental: true }) }])
      expect(profileFailuresOf(evidence)).toEqual([`profile: 1 merged mutant(s) are still Ignored for the ignoreStatic reason (an audit excludes nothing): ${keyOf(2)}`])
    })
  })
})
