/**
 * T-P2-16 (DoD 45): the mutation gate's pure rules, from stryker.config.gate.mjs, and (T-P2-70) the step
 * scripts/check-steps/65-mutation.mjs run with a fake Stryker run, and (T-P2-100) the audit profile's table, phases
 * and verifier with fake runs, and (T-P2-108) the main-line policy of check-step 67 over throwaway git repositories
 * with a hand-built `mutation-ledger` branch. It starts no Stryker run; it runs git, and the file is in SPAWNING_TESTS
 * (rule (d) of tests/vitest-projects.test.ts is static).
 */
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
  sourceLiterals,
  staticIgnored,
  titleLiterals,
} from "../stryker.config.gate.mjs"
import { canonicalJson, mutantKey } from "../scripts/mutation-enumerate.mjs"
import { REGISTER_PATH } from "../scripts/mutation-equivalents.mjs"
import { enumerations, run as runStep, scoreLines, strykerEnv } from "../scripts/check-steps/65-mutation.mjs"
import { EVIDENCE_FORMAT, auditRuns, auditTargets, manifestOf, mergeReports, reconfirmTimeouts, resultPhases, verify, workerEnv } from "../scripts/mutation-ledger.mjs"
import { LEDGER_REF, inputHash } from "../scripts/mutation-ledger.mjs"
import { requestDir } from "../scripts/mutation-runner.mjs"
import {
  ADVISORY_PACKAGES,
  CENSUS_TASK,
  EXIT_PACKAGES,
  PR_EVIDENCE_FORMAT,
  attestationHistory,
  PROJECTION_PATH,
  STALENESS_TARGET_DAYS,
  evaluate,
  namedTasks,
  readBound,
  redRequestDir,
  reliedTestFiles,
  stalenessBound,
  taskOfBranch,
  taskOfSubject,
  touchedPackage,
  unitOf,
} from "../scripts/mutation-policy.mjs"
import { run as runPolicyStep } from "../scripts/check-steps/67-mutation-policy.mjs"
import { outputOf } from "./support/run-command.mjs"
import { present } from "./support/present.ts"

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

  describe("a title written as a template literal with substitutions (T-P2-136)", () => {
    // The shape of lower-panic.test.ts's NAMED_KILLS loop, after a comment and a regex literal that each hold a backtick
    // (a scanner that took either for a template delimiter would misread every template after it).
    const KILLS = [
      "// a comment with a ` backtick and a ${brace}",
      "const quote = /[/`'\"]\\/`/g",
      "const label = `lbl`",
      "const KILLS = [",
      '  { site: "src/a.ts|x()", read: 3, sticky: true, target: "panic" },',
      "  { site: 'src/b.ts|if (f(\"y\")) {', read: -2, sticky: false, target: \"panic-rest\" },",
      "]",
      'describe("named kills", () => {',
      '  for (const kill of KILLS) it(`${kill.site}: read ${kill.read}${kill.sticky ? " recurring" : ""} in ${kill.target}`, () => {})',
      "})",
      'describe(`group ${({ k: "}`" }).k ? "one" : "two"}`, () => { it(`t ${`in${"ner"}`} end`, () => {}); it(`w ${"x"} y`, () => {}) })',
      "/* it(`${kill.site} only`) */",
    ].join("\n")
    const fixture = (names: string[]): string => fixtureRoot({ tsir: [], front: names, translate: [] }, { front: KILLS })

    it("reads string, number and template literals with brace depth and nested strings, outside comments and regexes", () => {
      const literals = sourceLiterals(KILLS)
      expect(literals.templates).toEqual([
        ["", ": read ", "", " in ", ""],
        ["group ", ""],
        ["in", ""],
        ["t ", " end"],
        ["w ", " y"],
      ])
      // Exactly these: nothing from the comments or the regular expression.
      expect(literals.strings).toEqual(
        new Set(["lbl", "src/a.ts|x()", "panic", 'src/b.ts|if (f("y")) {', "panic-rest", "named kills", " recurring", "", "}`", "one", "two", "ner", "x"]),
      )
      expect([...literals.numbers].sort()).toEqual(["-2", "2", "3"])
      expect(sourceLiterals("f(0x10, 1_000, 2.50, 7n, a - 4, b-5, .5)").numbers).toEqual(new Set(["16", "1000", "2.5", "7", "4", "5", "0.5"]))
      // A sign belongs to the next token only.
      expect(sourceLiterals("y = -a\n7").numbers).toEqual(new Set(["7"]))
      // A `/` after `)` or `]` divides; after `return` it starts a regular expression.
      expect(sourceLiterals('(a) / 2 + "q" / 1; x[0] / 3 + "r" / 1; return /"s"/').strings).toEqual(new Set(["q", "r"]))
      // An unterminated quote ends at the end of its line.
      expect(sourceLiterals("x = 'a\ny = \"b\"").strings).toEqual(new Set(["a", "b"]))
      expect(sourceLiterals('x = "a\\u0062\\x63\\n\\\\\\u{64}\\\ne\\\r\nf"; y = `d\\`${e}\\${f}`').strings).toEqual(new Set(["abc\n\\def"]))
      expect(sourceLiterals('y = `d\\`${e}\\${f}`').templates).toEqual([["d`", "${f}"]])
      // A malformed escape (not valid TypeScript) stands for its letter: the scan does not throw.
      expect(sourceLiterals('"\\xZ1" "\\u{110000}" "\\u{61" "\\u12"').strings).toEqual(new Set(["xZ1", "u{110000}", "u{61", "u12"]))
      expect(sourceLiterals('"\\u{61"').strings).toEqual(new Set(["u{61"]))
    })

    it("accepts the exact expanded name of a template-titled test, one substitution matching an empty string literal", () => {
      const names = [
        "named kills > src/a.ts|x(): read 3 recurring in panic",
        'named kills > src/b.ts|if (f("y")) {: read -2 in panic-rest',
        "group one > w x y",
      ]
      expect(consistencyFailures(fixture(names))).toEqual([])
    })

    it("rejects a renamed static part, a name truncated at either end, a renamed describe and a value no literal of the file spells", () => {
      const names = [
        "named kills > src/a.ts|x(): reads 3 recurring in panic",
        "named kills > src/a.ts|x(): read 3 recurring in pan",
        "named kills > a.ts|x(): read 3 recurring in panic",
        "old kills > src/a.ts|x(): read 3 recurring in panic",
        "named kills > src/c.ts|z(): read 3 recurring in panic",
        "named kills > src/a.ts|x(): read 7 recurring in panic",
        "named kills > src/a.ts|x(): read 3 sometimes in panic",
        "named kills > src/a.ts|x() only",
        "group three > w x y",
        "group one > t inner end",
        "grupo one > w x y",
        "group one > w x z",
        "group one > w y",
      ]
      expect(consistencyFailures(fixture(names))).toEqual(names.map((name) => undefinedName("front", name)))
    })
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
      vi.resetModules()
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
      // T-P4-22: the scored modes refuse on the ci profile (no mutation testing on CI); this drives the scoring logic
      // over a fake run's saved reports and starts no Stryker, so it pins the local profile and runs on CI too.
      vi.stubEnv("TSL_CHECK_PROFILE", "local")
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
      const statuses = Object.fromEntries(present(present(result.merged).files[FILE]).mutants.map((m: Json) => [m.id, m.status]))
      expect(statuses).toEqual({ [keyOf(1)]: "Killed", [keyOf(2)]: "Killed", [keyOf(3)]: "Killed", [keyOf(4)]: "Survived", [keyOf(5)]: "Timeout", [keyOf(6)]: "Killed" })
      // 5 detected of 6: nothing excluded (Phase A alone would have counted the only-static mutant undetected).
      expect([present(result.score).counts.detected, present(result.score).counts.total, present(result.score).counts.ignored]).toEqual([5, 6, 0])
    })

    it("a Phase C reversal replaces Phase A's kill, and a Phase B survivor counts undetected", () => {
      const reversed = verifyOf(evidenceOf([phaseA(), phaseB(), phaseC("Survived")]))
      expect(reversed.failures).toEqual([])
      expect([present(reversed.score).counts.detected, present(reversed.score).counts.survived, reversed.verdict]).toEqual([4, 2, "red"])
      const survivorB = verifyOf(evidenceOf([phaseA(), phaseB("Survived"), { ...phaseC(), report: reportOf(replace(phaseAMutants(), 2, mutant(2, "Survived", { static: true, coveredBy: [] })), { ignoreStatic: false, incremental: true }) }]))
      expect(survivorB.failures).toEqual([])
      expect(present(survivorB.score).counts.detected).toBe(4)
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
        calls.push({ run: "seeded", seed: present(mergeReports([seed]).files[FILE]).mutants.map((m: Json) => `${m.id.split(":")[1]} ${m.status}`), targets, ...options })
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
    const head = outputOf("git", ["rev-parse", "HEAD"]).trim()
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

describe("the main-line mutation policy, check-step 67 (T-P2-108, D-15 decisions 11 and 12)", () => {
  const POLICY_GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" }
  const pgit = (root: string, args: string[], input?: string, env: Record<string, string> = {}): string =>
    outputOf("git", args, { cwd: root, input, env: { ...POLICY_GIT_ENV, ...env } }).trim()
  const VERSIONS = { node: "v-test", stryker: "0.0.0-test" }
  const REAL_PROJECTION = readFileSync(path.resolve(import.meta.dirname, "..", PROJECTION_PATH), "utf8")
  const FIXTURES = path.resolve(import.meta.dirname, "fixtures/mutation-policy")
  const fixtureProjection = (name: string): unknown => JSON.parse(readFileSync(path.join(FIXTURES, name), "utf8"))
  const RELIED_TEST = "packages/tsir/test/a.test.ts"
  const NOW = new Date("2026-12-12T12:00:00Z")

  type Entry = { manifest: any; result: any; integrity: string[] }
  type PolicyRepo = { root: string; ledger: Map<string, Entry> }

  const write = (root: string, files: Record<string, string>): void => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), text)
    }
  }
  const commit = (root: string, message: string, files: Record<string, string> = {}): string => {
    write(root, files)
    pgit(root, ["add", "-A"])
    pgit(root, ["commit", "-q", "--allow-empty", "-m", message])
    return pgit(root, ["rev-parse", "HEAD"])
  }

  /** The committed scope file of the throwaway repository (D-16): f.ts is front-core, r.ts front-rest. */
  const FRONT_CORE = { name: "front-core", files: ["packages/front/src/f.ts"] }
  const SCOPE_FILE = JSON.stringify({ "front-core": FRONT_CORE.files, "front-rest": ["packages/front/src/r.ts"] }, null, 2)

  /** A throwaway repository shaped like this one: tsir, front (depends on tsir), translate (tests import front's src), smt. */
  const policyRepo = (extra: Record<string, string> = {}): PolicyRepo => {
    const root = mkdtempSync(path.join(tmpdir(), "mutation-policy-"))
    roots.push(root)
    const pkg = (name: string, deps: string[] = []) => JSON.stringify({ name: `@ts-lean/${name}`, dependencies: Object.fromEntries(deps.map((d) => [`@ts-lean/${d}`, "workspace:*"])) })
    write(root, {
      "packages/tsir/package.json": pkg("tsir"),
      "packages/tsir/src/a.ts": "export const a = 1\n",
      [RELIED_TEST]: 'it("kills", () => {})\n',
      "packages/tsir/test/other.test.ts": 'it("relies on nothing", () => {})\n',
      "packages/front/package.json": pkg("front", ["tsir"]),
      "packages/front/src/f.ts": "export const f = 1\n",
      "packages/front/src/r.ts": "export const r = 1\n",
      "packages/front/src/types.d.ts": "export type T = 1\n",
      "packages/front/test/f.test.ts": 'it("f", () => {})\n',
      ".plan/mutation-scope.json": SCOPE_FILE,
      "packages/translate/package.json": pkg("translate", ["tsir"]),
      "packages/translate/src/t.ts": "export const t = 1\n",
      "packages/translate/test/t.test.ts": 'import { f } from "../../front/src/f.ts"\nit("t", () => f)\n',
      "packages/smt/package.json": pkg("smt", ["tsir"]),
      "packages/smt/src/s.ts": "export const s = 1\n",
      "docs/notes.md": "notes\n",
      [PROJECTION_PATH]: REAL_PROJECTION,
      ...extra,
    })
    pgit(root, ["init", "-q", "-b", "main"])
    pgit(root, ["config", "user.name", "t"])
    pgit(root, ["config", "user.email", "t@t"])
    commit(root, "fixture")
    return { root, ledger: new Map() }
  }

  /** Appends a manifest to the repository's `mutation-ledger` (git plumbing, like publish) and records its verified result. */
  const attest = (repo: PolicyRepo, pkg: string, at: string, result: any, manifest: Record<string, unknown> = {}, hash = inputHash(repo.root, at, pkg, VERSIONS)): string => {
    const dir = `attestations/${pkg}/${at}/${hash}`
    const full = { format: "tsl-mutation-attestation/1", package: pkg, commit: at, date: "2026-12-11", profile: "audit", inputHash: hash, ...manifest }
    const scratch = mkdtempSync(path.join(tmpdir(), "mutation-policy-index-"))
    roots.push(scratch)
    const env = { GIT_INDEX_FILE: path.join(scratch, "index") }
    let parent: string | null = null
    try {
      parent = pgit(repo.root, ["rev-parse", "--verify", "--quiet", LEDGER_REF])
    } catch {
      parent = null
    }
    if (parent !== null) pgit(repo.root, ["read-tree", parent], undefined, env)
    const blob = pgit(repo.root, ["hash-object", "-w", "--stdin"], JSON.stringify(full))
    pgit(repo.root, ["update-index", "--add", "--cacheinfo", `100644,${blob},${dir}/manifest.json`], undefined, env)
    const tree = pgit(repo.root, ["write-tree"], undefined, env)
    const next = pgit(repo.root, ["commit-tree", tree, ...(parent === null ? [] : ["-p", parent]), "-m", `attest ${pkg}`])
    pgit(repo.root, ["update-ref", LEDGER_REF, next])
    repo.ledger.set(dir, { manifest: full, result, integrity: [] })
    return dir
  }

  const merged = { files: { "packages/tsir/src/a.ts": { mutants: [{ killedBy: [`${RELIED_TEST}@1:1\nkills`] }] } }, testFiles: { [RELIED_TEST]: { tests: [] } } }
  const red = { verdict: "red", score: { strict: 70 }, merged }
  const green = { verdict: "green", score: { strict: 85 }, merged }

  const policy = (repo: PolicyRepo, options: Record<string, unknown> = {}) =>
    evaluate(repo.root, { versions: VERSIONS, now: NOW, read: (dir: string) => repo.ledger.get(dir) ?? { manifest: null, result: null, integrity: [`${dir} unknown`] }, ...options })

  /** A task file at `.plan/phases/P2-translator/tasks/<id>-x.md` with a body and a handoff log. */
  const taskFile = (id: string, body: string, handoff = ""): Record<string, string> => ({
    [`.plan/phases/P2-translator/tasks/${id}-x.md`]: `---\nid: ${id}\nstatus: todo\n---\n\n# ${id}\n\n${body}\n\n## Handoff log\n\n${handoff}\n`,
  })

  /** tsir red at the fixture commit, its remediation T-P2-900 filed on main citing the request, then a branch. */
  const redTsir = (handoff = "", branch = "tsl/T-P2-901-other"): PolicyRepo & { requestDir: string } => {
    const repo = policyRepo()
    const at = pgit(repo.root, ["rev-parse", "HEAD"])
    const hash = inputHash(repo.root, at, "tsir", VERSIONS)
    attest(repo, "tsir", at, red, {}, hash)
    const dir = redRequestDir("tsir", at, hash)
    commit(repo.root, "plan(tasks): file the tsir remediation", taskFile("T-P2-900", `Remediates the red filing request \`${dir}\`.`, handoff))
    pgit(repo.root, ["checkout", "-q", "-b", branch])
    return { ...repo, requestDir: dir }
  }

  const prEvidence = (repo: PolicyRepo, extra: Record<string, unknown> = {}) => ({
    format: PR_EVIDENCE_FORMAT,
    package: "tsir",
    head: pgit(repo.root, ["rev-parse", "HEAD"]),
    cold: true,
    selected: ["k1"],
    newSurvivors: [],
    ...extra,
  })

  describe("(b) the staleness bound is set from the projection, or escalated to H-16", () => {
    it("binds no bound on the committed projection, which does not fit 7 days, and prints its figures and H-16", () => {
      const bound = readBound(path.resolve(import.meta.dirname, ".."))
      expect(bound.bound).toBeNull()
      expect(bound.fits).toBe(false)
      expect(bound.reason).toContain("51.72 to 113.13 wall-days central at load 20 to 70 (4961.9 machine-h), low bracket from 23.28")
      const result = policy(policyRepo())
      expect(result.status).toBe(0)
      expect(result.lines[0]).toMatch(/^mutation policy: staleness: no bound is bound: the audit cycle does not fit 7 days: .*escalated to owner gate H-16 .*frozen-input exit procedure/)
    })

    it("binds exactly the 7-day target when every load fits, and none when one load is over: never a looser number", () => {
      expect(STALENESS_TARGET_DAYS).toBe(7)
      expect(stalenessBound(fixtureProjection("projection-fits.json"))).toMatchObject({ bound: 7, fits: true })
      expect(stalenessBound(fixtureProjection("projection-one-load-over.json"))).toMatchObject({ bound: null, fits: false })
      // The bound is the target itself, not the projected figure.
      expect(stalenessBound(fixtureProjection("projection-fits.json"), 10)).toMatchObject({ bound: 10, fits: true })
      expect(() => stalenessBound({ cycle: { central: { wallDaysAtLoad: {} } } })).toThrow(/no central audit-cycle wall-days/)
      expect(() => stalenessBound({ cycle: { central: { wallDaysAtLoad: { "20": "3" } } } })).toThrow(/no central audit-cycle wall-days/)
    })

    it("fails the step when the projection is missing (the bound is never set without it)", () => {
      const repo = policyRepo()
      rmSync(path.join(repo.root, PROJECTION_PATH))
      const result = policy(repo)
      expect(result.status).toBe(1)
      expect(result.errors[0]).toContain(`${PROJECTION_PATH} is missing or does not parse`)
    })

    it("with a bound, an attestation older than it gets a re-attestation filing request; without one it does not", () => {
      const repo = policyRepo()
      const at = pgit(repo.root, ["rev-parse", "HEAD"])
      attest(repo, "tsir", at, green, { date: "2026-12-01" })
      const bound = stalenessBound(fixtureProjection("projection-fits.json"))
      const stale = policy(repo, { bound })
      expect(stale.status).toBe(0)
      expect(stale.lines).toContain(`mutation policy: filing request: re-attest tsir at ${at.slice(0, 12)} (input hash ${inputHash(repo.root, at, "tsir", VERSIONS).slice(0, 12)}): the latest attestation (${at.slice(0, 12)} (2026-12-01)) is 11 days old (> 7)`)
      expect(stale.lines.find((line) => line.startsWith("mutation policy: tsir: "))).toContain("older than 7 days")
      const unbound = policy(repo)
      expect(unbound.lines.filter((line) => line.includes("filing request"))).toEqual([])
      // Seven days old is not older than the bound.
      expect(policy(repo, { bound, now: new Date("2026-12-08T23:00:00Z") }).lines.filter((line) => line.includes("filing request"))).toEqual([])
    })

    it("marks every dependent's attestation stale when a workspace dependency's src changes", () => {
      const repo = policyRepo()
      const at = pgit(repo.root, ["rev-parse", "HEAD"])
      for (const pkg of ["front", "translate"]) attest(repo, pkg, at, green)
      expect(policy(repo).lines.filter((line) => line.includes("fresh"))).toHaveLength(2)
      commit(repo.root, "T-P2-950: change tsir", { "packages/tsir/src/a.ts": "export const a = 2\n" })
      const lines = policy(repo).lines
      for (const pkg of ["front", "translate"]) {
        expect(lines.find((line) => line.startsWith(`mutation policy: ${pkg}: `))).toContain("stale by input since")
        expect(lines.find((line) => line.startsWith(`mutation policy: ${pkg}: `))).toContain("workspace dependency tsir src")
      }
    })
  })

  describe("(a) a red package admits only its remediation, or a clean cold PR-mode run", () => {
    it("red-admit: the remediation task (it cites the red filing request) may touch the package", () => {
      const repo = redTsir("", "tsl/T-P2-900-fix")
      const [, , , at, hash] = repo.requestDir.split("/")
      // The runner's red filing request lives where the policy looks for its citation.
      expect(repo.requestDir).toBe(requestDir("tsir", "red", at, hash))
      commit(repo.root, "T-P2-900: kill the survivors", { "packages/tsir/src/a.ts": "export const a = 3\n", [RELIED_TEST]: 'it("kills harder", () => {})\n' })
      const result = policy(repo)
      expect(result.errors).toEqual([])
      expect(result.status).toBe(0)
      expect(result.lines).toContain("mutation policy: tsir is red; the merge's tasks touching it (T-P2-900) are its remediation (T-P2-900) or named in its handoff")
      // Only a new attestation restores green.
      expect(result.lines).toContain("mutation policy: tsir stays red until a new green attestation")
    })

    it("red-admit: a task the remediation's handoff log names as part of it; a mention outside the handoff does not count", () => {
      const named = redTsir("### 2026-12-12 · orchestrator\n- T-P2-901 is part of this remediation.")
      commit(named.root, "T-P2-901: part of the fix", { "packages/tsir/src/a.ts": "export const a = 4\n" })
      expect(policy(named).status).toBe(0)

      const body = policyRepo()
      const at = pgit(body.root, ["rev-parse", "HEAD"])
      const hash = inputHash(body.root, at, "tsir", VERSIONS)
      attest(body, "tsir", at, red, {}, hash)
      commit(body.root, "plan(tasks): remediation", taskFile("T-P2-900", `Remediates \`${redRequestDir("tsir", at, hash)}\`; see also T-P2-901.`, "- T-P2-9011 and T-P2-90 only."))
      commit(body.root, "plan(tasks): other", taskFile("T-P2-901", "other"))
      pgit(body.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(body.root, "T-P2-901: not named in the handoff", { "packages/tsir/src/a.ts": "export const a = 5\n" })
      const result = policy(body)
      expect(result.status).toBe(1)
      expect(result.errors).toEqual([
        "mutation policy: tsir is red: the merge is not admitted for T-P2-901: not the remediation (T-P2-900) nor named in its handoff; no cold PR-mode result (TSL_MUTATION_PR_EVIDENCE)",
      ])
    })

    it("red-reject: another task touching the red package, with no PR-mode result, or no remediation filed", () => {
      const repo = redTsir()
      commit(repo.root, "T-P2-901: unrelated change", { "packages/tsir/src/a.ts": "export const a = 6\n" })
      const result = policy(repo)
      expect(result.status).toBe(1)
      expect(result.errors[0]).toMatch(/^mutation policy: tsir is red: the merge is not admitted for T-P2-901: not the remediation \(T-P2-900\)/)

      const unfiled = policyRepo()
      attest(unfiled, "tsir", pgit(unfiled.root, ["rev-parse", "HEAD"]), red)
      pgit(unfiled.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(unfiled.root, "T-P2-901: change", { "packages/tsir/test/other.test.ts": 'it("changed", () => {})\n' })
      expect(policy(unfiled).errors[0]).toContain("no remediation task cites a red filing request of the current red streak")
    })

    it("red-admit by a cold PR-mode run with zero new survivors; red-reject when it shows one, is not cold, is at another head, or a relied test changes", () => {
      const repo = redTsir()
      commit(repo.root, "T-P2-901: harmless change", { "packages/tsir/src/a.ts": "export const a = 7\n", "packages/tsir/test/other.test.ts": 'it("more", () => {})\n' })
      const ok = policy(repo, { prEvidence: prEvidence(repo) })
      expect(ok.errors).toEqual([])
      expect(ok.lines).toContain("mutation policy: tsir is red; T-P2-901 admitted by a cold PR-mode run with zero new survivors that removes or modifies no killedBy-relied test")
      expect(policy(repo, { prEvidence: prEvidence(repo, { newSurvivors: ["packages/tsir/src/a.ts:1:1-1:2 X"] }) }).errors[0]).toContain("the PR-mode run shows 1 new survivor(s)")
      expect(policy(repo, { prEvidence: prEvidence(repo, { cold: false }) }).errors[0]).toContain("the PR-mode run was not cold")
      expect(policy(repo, { prEvidence: prEvidence(repo, { head: "0".repeat(40) }) }).errors[0]).toContain("the PR-mode result is at 000000000000, not HEAD")
      expect(policy(repo, { prEvidence: prEvidence(repo, { package: "front" }) }).errors[0]).toContain('the PR-mode result is of package "front", not tsir')
      expect(policy(repo, { prEvidence: prEvidence(repo, { format: "x" }) }).errors[0]).toContain(`not a ${PR_EVIDENCE_FORMAT} record`)
      expect(policy(repo, { prEvidence: prEvidence(repo, { newSurvivors: undefined }) }).errors[0]).toContain("lists no newSurvivors")

      // Modifying (or removing) a test file the latest attestation's killedBy relies on is never admitted by PR mode.
      commit(repo.root, "T-P2-901: touch a relied test", { [RELIED_TEST]: 'it("kills", () => { /* edited */ })\n' })
      expect(policy(repo, { prEvidence: prEvidence(repo) }).errors[0]).toContain(`it removes or modifies killedBy-relied test file(s): ${RELIED_TEST}`)
      rmSync(path.join(repo.root, RELIED_TEST))
      commit(repo.root, "T-P2-901: remove a relied test")
      expect(policy(repo, { prEvidence: prEvidence(repo) }).errors[0]).toContain(`killedBy-relied test file(s): ${RELIED_TEST}`)
      expect(reliedTestFiles(merged)).toEqual([RELIED_TEST])
    })

    it("judges each task of the range: unattributed commits on a detached stack touching the package are not admitted", () => {
      const repo = redTsir()
      commit(repo.root, "T-P2-900: the fix", { "packages/tsir/src/a.ts": "export const a = 8\n" })
      commit(repo.root, "no task id here", { "packages/tsir/src/a.ts": "export const a = 9\n" })
      pgit(repo.root, ["checkout", "-q", "--detach"])
      const result = policy(repo)
      expect(result.errors).toEqual([
        "mutation policy: tsir is red: the merge is not admitted for unattributed commits: not the remediation (T-P2-900) nor named in its handoff; no cold PR-mode result (TSL_MUTATION_PR_EVIDENCE)",
      ])
    })

    it("a merge that does not touch the red package passes; a dependency's src, a reached package's src and shared mutation config do touch it", () => {
      const repo = policyRepo()
      const at = pgit(repo.root, ["rev-parse", "HEAD"])
      for (const pkg of ["front", "translate"]) attest(repo, pkg, at, { ...red, merged: { files: {}, testFiles: {} } })
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: smt and docs only", { "packages/smt/src/s.ts": "export const s = 2\n", "docs/notes.md": "more\n" })
      const clean = policy(repo)
      expect(clean.status).toBe(0)
      expect(clean.lines).toContain("mutation policy: front is red; the merge does not touch it")
      expect(clean.lines).toContain("mutation policy: translate is red; the merge does not touch it")

      commit(repo.root, "T-P2-901: tsir src", { "packages/tsir/src/a.ts": "export const a = 10\n" })
      expect(policy(repo).errors.map((line) => present(line.split(":")[1]).trim())).toEqual(["front is red", "translate is red"])

      const reached = policyRepo()
      attest(reached, "translate", pgit(reached.root, ["rev-parse", "HEAD"]), { ...red, merged: { files: {}, testFiles: {} } })
      pgit(reached.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(reached.root, "T-P2-901: front src", { "packages/front/src/f.ts": "export const f = 2\n" })
      expect(policy(reached).errors[0]).toContain("translate is red: the merge is not admitted for T-P2-901")

      const config = policyRepo()
      attest(config, "front", pgit(config.root, ["rev-parse", "HEAD"]), { ...red, merged: { files: {}, testFiles: {} } })
      pgit(config.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(config.root, "T-P2-901: the skip list", { "stryker.config.skip.json": "{}\n" })
      expect(policy(config).errors[0]).toContain("front is red: the merge is not admitted for T-P2-901")

      // A test file outside the package that the latest attestation's run used touches it too.
      const rooted = policyRepo({ "tests/front-root.test.ts": 'it("r", () => {})\n' })
      attest(rooted, "front", pgit(rooted.root, ["rev-parse", "HEAD"]), { ...red, merged: { files: {}, testFiles: { "tests/front-root.test.ts": { tests: [] } } } })
      pgit(rooted.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(rooted.root, "T-P2-901: a root test", { "tests/front-root.test.ts": 'it("r2", () => {})\n' })
      expect(policy(rooted).errors[0]).toContain("front is red: the merge is not admitted for T-P2-901")
    })

    it("a green latest attestation enforces no admission rule", () => {
      const repo = policyRepo()
      attest(repo, "tsir", pgit(repo.root, ["rev-parse", "HEAD"]), green)
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 11\n", [RELIED_TEST]: "" })
      expect(policy(repo).status).toBe(0)
    })

    it("red-admit: the remediation stays admitted when main moves and the runner re-attests the still-red package (a new red request)", () => {
      const repo = policyRepo()
      const c1 = pgit(repo.root, ["rev-parse", "HEAD"])
      const h1 = inputHash(repo.root, c1, "tsir", VERSIONS)
      const d1 = attest(repo, "tsir", c1, red, {}, h1)
      attest(repo, "front", c1, green)
      const r1 = redRequestDir("tsir", c1, h1)
      commit(repo.root, "plan(tasks): file the tsir remediation", taskFile("T-P2-900", `Remediates the red filing request \`${r1}\`.`))
      // An unrelated merge into main changes tsir's input hash; the runner re-attests tsir, still red: request R2.
      const c2 = commit(repo.root, "T-P2-901: smt only", { "packages/smt/src/s.ts": "export const s = 20\n" })
      const h2 = inputHash(repo.root, c2, "tsir", VERSIONS)
      expect(h2).not.toBe(h1)
      const d2 = attest(repo, "tsir", c2, red, {}, h2)
      expect(redRequestDir("tsir", c2, h2)).not.toBe(r1)
      // The package's attestations, newest first, and only its own (front's green one is not in tsir's streak).
      expect(attestationHistory(repo.root, "tsir")).toEqual([d2, d1])
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-900-fix"])
      commit(repo.root, "T-P2-900: kill the survivors", { "packages/tsir/src/a.ts": "export const a = 21\n" })
      const result = policy(repo)
      expect(result.errors).toEqual([])
      expect(result.status).toBe(0)
      expect(result.lines).toContain("mutation policy: tsir is red; the merge's tasks touching it (T-P2-900) are its remediation (T-P2-900) or named in its handoff")
    })

    it("red-reject: a red request from before an intervening green attestation (an earlier red streak) admits nothing", () => {
      const repo = policyRepo()
      const c1 = pgit(repo.root, ["rev-parse", "HEAD"])
      const h1 = inputHash(repo.root, c1, "tsir", VERSIONS)
      attest(repo, "tsir", c1, red, {}, h1)
      commit(repo.root, "plan(tasks): file the tsir remediation", taskFile("T-P2-900", `Remediates \`${redRequestDir("tsir", c1, h1)}\`.`))
      attest(repo, "tsir", commit(repo.root, "T-P2-901: smt", { "packages/smt/src/s.ts": "export const s = 30\n" }), green)
      attest(repo, "tsir", commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 31\n" }), red)
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-900-fix"])
      commit(repo.root, "T-P2-900: kill the survivors", { "packages/tsir/src/a.ts": "export const a = 32\n" })
      const result = policy(repo)
      expect(result.status).toBe(1)
      expect(result.errors).toEqual([
        "mutation policy: tsir is red: the merge is not admitted for T-P2-900: no remediation task cites a red filing request of the current red streak; no cold PR-mode result (TSL_MUTATION_PR_EVIDENCE)",
      ])
    })

    it("a refused latest attestation enforces nothing on its own, and does not end a red streak behind it", () => {
      const refused = { verdict: "refused", failures: ["format"] }
      const alone = policyRepo()
      attest(alone, "tsir", pgit(alone.root, ["rev-parse", "HEAD"]), refused)
      pgit(alone.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(alone.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 40\n" })
      const free = policy(alone)
      expect(free.status).toBe(0)
      expect(free.lines).toContain("mutation policy: tsir: no red attestation since the last green one; no admission rule to enforce")

      const behind = policyRepo()
      const c1 = pgit(behind.root, ["rev-parse", "HEAD"])
      attest(behind, "tsir", c1, red)
      attest(behind, "tsir", commit(behind.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 41\n" }), refused)
      pgit(behind.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(behind.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 42\n" })
      const held = policy(behind)
      expect(held.status).toBe(1)
      expect(held.lines).toContain(`mutation policy: tsir: the latest re-verified verdict is red at ${c1.slice(0, 12)} (2026-12-11); a refused attestation does not end a red streak`)
      expect(held.errors[0]).toMatch(/^mutation policy: tsir is red: the merge is not admitted for T-P2-901: no remediation task cites/)

      // A green attestation ends the streak even when no red has been collected after it: a refused re-attestation
      // after a green one must not bring back the older red rule (D-15 decision 11 rejects that over-blocking).
      const afterGreen = policyRepo()
      attest(afterGreen, "tsir", pgit(afterGreen.root, ["rev-parse", "HEAD"]), red)
      attest(afterGreen, "tsir", commit(afterGreen.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 49\n" }), green)
      attest(afterGreen, "tsir", commit(afterGreen.root, "T-P2-903: smt", { "packages/smt/src/s.ts": "export const s = 50\n" }), refused)
      pgit(afterGreen.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(afterGreen.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 51\n" })
      const ended = policy(afterGreen)
      expect(ended.errors).toEqual([])
      expect(ended.status).toBe(0)
      expect(ended.lines).toContain("mutation policy: tsir: no red attestation since the last green one; no admission rule to enforce")
    })

    it("red-reject: under a refused latest attestation after a red one, the PR-mode route still refuses a change to a killedBy-relied test", () => {
      const repo = policyRepo()
      attest(repo, "tsir", pgit(repo.root, ["rev-parse", "HEAD"]), red)
      attest(repo, "tsir", commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 43\n" }), { verdict: "refused", failures: ["format"] })
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: touch a relied test", { [RELIED_TEST]: 'it("kills", () => { /* edited */ })\n' })
      const result = policy(repo, { prEvidence: prEvidence(repo) })
      expect(result.status).toBe(1)
      expect(result.errors[0]).toContain(`killedBy-relied test file(s): ${RELIED_TEST}`)
    })

    it("red-admit: a remediation filed from a later red request of the streak (not the first) is admitted", () => {
      const repo = policyRepo()
      attest(repo, "tsir", pgit(repo.root, ["rev-parse", "HEAD"]), red)
      const c2 = commit(repo.root, "T-P2-901: smt only", { "packages/smt/src/s.ts": "export const s = 44\n" })
      const h2 = inputHash(repo.root, c2, "tsir", VERSIONS)
      attest(repo, "tsir", c2, red, {}, h2)
      commit(repo.root, "plan(tasks): file the tsir remediation", taskFile("T-P2-900", `Remediates the red filing request \`${redRequestDir("tsir", c2, h2)}\`.`))
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-900-fix"])
      commit(repo.root, "T-P2-900: kill the survivors", { "packages/tsir/src/a.ts": "export const a = 45\n" })
      const result = policy(repo)
      expect(result.errors).toEqual([])
      expect(result.status).toBe(0)
      expect(result.lines).toContain("mutation policy: tsir is red; the merge's tasks touching it (T-P2-900) are its remediation (T-P2-900) or named in its handoff")
    })

    it("red-admit: a broken attestation inside the red streak neither extends nor ends it (the first request still admits)", () => {
      const repo = policyRepo()
      const c1 = pgit(repo.root, ["rev-parse", "HEAD"])
      const h1 = inputHash(repo.root, c1, "tsir", VERSIONS)
      attest(repo, "tsir", c1, red, {}, h1)
      commit(repo.root, "plan(tasks): file the tsir remediation", taskFile("T-P2-900", `Remediates the red filing request \`${redRequestDir("tsir", c1, h1)}\`.`))
      const d2 = attest(repo, "tsir", commit(repo.root, "T-P2-901: smt", { "packages/smt/src/s.ts": "export const s = 46\n" }), red)
      repo.ledger.get(d2)!.integrity = ["broken"]
      attest(repo, "tsir", commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 47\n" }), red)
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-900-fix"])
      commit(repo.root, "T-P2-900: kill the survivors", { "packages/tsir/src/a.ts": "export const a = 48\n" })
      const result = policy(repo)
      expect(result.errors).toEqual([])
      expect(result.status).toBe(0)
    })

    it("red-reject: a broken GREEN attestation inside the red streak does not end it (a refused latest one keeps the red behind it)", () => {
      const repo = policyRepo()
      const c1 = pgit(repo.root, ["rev-parse", "HEAD"])
      attest(repo, "tsir", c1, red)
      // A broken entry can still carry a verdict (readAttestation: a report that is not the merge of its evidence).
      const d2 = attest(repo, "tsir", commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 52\n" }), green)
      repo.ledger.get(d2)!.integrity = ["broken"]
      attest(repo, "tsir", commit(repo.root, "T-P2-903: smt", { "packages/smt/src/s.ts": "export const s = 53\n" }), { verdict: "refused", failures: ["format"] })
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 54\n" })
      const result = policy(repo)
      expect(result.status).toBe(1)
      expect(result.lines).toContain(`mutation policy: tsir: the latest re-verified verdict is red at ${c1.slice(0, 12)} (2026-12-11); a refused attestation does not end a red streak`)
      expect(result.errors[0]).toMatch(/^mutation policy: tsir is red: the merge is not admitted for T-P2-901: no remediation task cites/)
    })

    it("red-reject: a broken RED attestation does not extend the streak (its request alone admits nothing)", () => {
      const repo = policyRepo()
      attest(repo, "tsir", pgit(repo.root, ["rev-parse", "HEAD"]), red)
      const c2 = commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 55\n" })
      const h2 = inputHash(repo.root, c2, "tsir", VERSIONS)
      const d2 = attest(repo, "tsir", c2, red, {}, h2)
      repo.ledger.get(d2)!.integrity = ["broken"]
      attest(repo, "tsir", commit(repo.root, "T-P2-903: smt", { "packages/smt/src/s.ts": "export const s = 56\n" }), red)
      commit(repo.root, "plan(tasks): file the tsir remediation", taskFile("T-P2-900", `Remediates the red filing request \`${redRequestDir("tsir", c2, h2)}\`.`))
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-900-fix"])
      commit(repo.root, "T-P2-900: kill the survivors", { "packages/tsir/src/a.ts": "export const a = 57\n" })
      const result = policy(repo)
      expect(result.status).toBe(1)
      expect(result.errors).toEqual([
        "mutation policy: tsir is red: the merge is not admitted for T-P2-900: no remediation task cites a red filing request of the current red streak; no cold PR-mode result (TSL_MUTATION_PR_EVIDENCE)",
      ])
    })

    it("a broken latest attestation enforces no admission rule here, even with a verdict and a red streak behind it (check-step 66 fails on it)", () => {
      const repo = policyRepo()
      attest(repo, "tsir", pgit(repo.root, ["rev-parse", "HEAD"]), red)
      const d2 = attest(repo, "tsir", commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 58\n" }), red)
      repo.ledger.get(d2)!.integrity = ["broken"]
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 59\n" })
      const result = policy(repo)
      expect(result.errors).toEqual([])
      expect(result.status).toBe(0)
      expect(result.lines).toContain("mutation policy: tsir: the latest attestation is broken (check-step 66 reports it); no claim to enforce")
    })

    it("a red latest attestation is its own enforcing claim: no streak line is printed for it", () => {
      const repo = redTsir()
      commit(repo.root, "T-P2-901: change tsir", { "packages/tsir/src/a.ts": "export const a = 60\n" })
      const result = policy(repo)
      expect(result.status).toBe(1)
      expect(result.lines.filter((line) => line.includes("does not end a red streak"))).toEqual([])
    })

    it("under a refused latest attestation, the relied tests and the touching test files come from the NEWEST red of the streak", () => {
      const ROOT_TEST = "tests/tsir-root.test.ts"
      const newer = { files: { "packages/tsir/src/a.ts": { mutants: [{ killedBy: [`${ROOT_TEST}@1:1\nkills`] }] } }, testFiles: { [ROOT_TEST]: { tests: [] } } }
      const refusedAfterTwoReds = (): PolicyRepo => {
        const repo = policyRepo({ [ROOT_TEST]: 'it("root", () => {})\n' })
        attest(repo, "tsir", pgit(repo.root, ["rev-parse", "HEAD"]), red)
        attest(repo, "tsir", commit(repo.root, "T-P2-902: smt", { "packages/smt/src/s.ts": "export const s = 49\n" }), { ...red, merged: newer })
        attest(repo, "tsir", commit(repo.root, "T-P2-903: smt", { "packages/smt/src/s.ts": "export const s = 50\n" }), { verdict: "refused", failures: ["format"] })
        pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
        return repo
      }
      // A root-level test file touches tsir only through the newest red's testFiles, and the newest red relies on it.
      const repo = refusedAfterTwoReds()
      commit(repo.root, "T-P2-901: touch the newest red's relied test", { [ROOT_TEST]: 'it("root", () => { /* edited */ })\n' })
      const result = policy(repo, { prEvidence: prEvidence(repo) })
      expect(result.status).toBe(1)
      expect(result.errors[0]).toContain(`killedBy-relied test file(s): ${ROOT_TEST}`)
      // The oldest red's relied test is not the newest red's: a clean cold PR-mode run admits a change to it.
      const other = refusedAfterTwoReds()
      commit(other.root, "T-P2-901: touch the oldest red's relied test", { [RELIED_TEST]: 'it("kills", () => { /* edited */ })\n' })
      const admitted = policy(other, { prEvidence: prEvidence(other) })
      expect(admitted.errors).toEqual([])
      expect(admitted.status).toBe(0)
    })

    it("red-admit: a commit without a task id on the remediation's branch is the branch's task", () => {
      const repo = redTsir("", "tsl/T-P2-900-fix")
      commit(repo.root, "kill the survivors", { "packages/tsir/src/a.ts": "export const a = 50\n" })
      const result = policy(repo)
      expect(result.errors).toEqual([])
      expect(result.lines).toContain("mutation policy: tsir is red; the merge's tasks touching it (T-P2-900) are its remediation (T-P2-900) or named in its handoff")
    })

    it("red-reject: a handoff naming XT-P2-901 does not name T-P2-901", () => {
      expect([...namedTasks("XT-P2-901, -T-P2-903, T-P2-902; T-P2-9041")]).toEqual(["T-P2-902", "T-P2-9041"])
      const repo = redTsir("- XT-P2-901 is part of this remediation.")
      commit(repo.root, "T-P2-901: not named", { "packages/tsir/src/a.ts": "export const a = 51\n" })
      expect(policy(repo).errors[0]).toContain("the merge is not admitted for T-P2-901: not the remediation (T-P2-900) nor named in its handoff")
    })

    it("red-reject: renaming a killedBy-relied test file is removing it (renames are read as a deletion and an addition)", () => {
      const repo = redTsir()
      // Two renames in one commit: with rename detection on, the three-field R entries would misalign the parse.
      pgit(repo.root, ["mv", "packages/tsir/src/a.ts", "packages/tsir/src/a2.ts"])
      pgit(repo.root, ["mv", RELIED_TEST, "packages/tsir/test/b.test.ts"])
      commit(repo.root, "T-P2-901: rename")
      const result = policy(repo, { prEvidence: prEvidence(repo) })
      expect(result.status).toBe(1)
      expect(result.errors[0]).toContain(`it removes or modifies killedBy-relied test file(s): ${RELIED_TEST}`)
    })
  })

  describe("(c) phase exits and releases need green audit attestations at the exit commit's input hash", () => {
    /** Attests every exit unit at `at`: front-core as a scoped front attestation (its verified result records FRONT_CORE). */
    const attestAll = (repo: PolicyRepo, at: string, overrides: Record<string, any> = {}) => {
      for (const name of EXIT_PACKAGES) {
        const unit = unitOf(name)
        const result = overrides[name]?.result ?? green
        attest(repo, unit.package, at, unit.scope === null || "scope" in result ? result : { ...result, scope: FRONT_CORE }, overrides[name]?.manifest ?? {})
      }
    }
    /** The policy with the front refusal-guard census complete (T-P2-155's record, faked). */
    const censused = (repo: PolicyRepo, options: Record<string, unknown> = {}) => policy(repo, { census: () => null, ...options })

    it("the exit units are tsir, translate and front-core; front-rest is advisory (D-16)", () => {
      expect(EXIT_PACKAGES).toEqual(["tsir", "translate", "front-core"])
      expect(ADVISORY_PACKAGES).toEqual(["front-rest"])
      expect(unitOf("front-core")).toEqual({ package: "front", scope: "front-core" })
      expect(unitOf("front-rest")).toEqual({ package: "front", scope: "front-rest" })
      expect(unitOf("tsir")).toEqual({ package: "tsir", scope: null })
      expect(EXIT_PACKAGES).not.toContain("front")
    })

    it("exit-hash: T-P2-EXIT passes when tsir, translate and front-core are attested at its input hash, plan-only commits included", () => {
      const repo = policyRepo()
      const at = pgit(repo.root, ["rev-parse", "HEAD"])
      attestAll(repo, at)
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-EXIT-p2-exit"])
      // Plan-only commits after the attested commit leave the input hash equal (the frozen-input procedure).
      commit(repo.root, "T-P2-EXIT: exit report", { ".plan/phases/P2-translator/reports/P2-exit.md": "report\n", "docs/notes.md": "exit\n" })
      const result = censused(repo)
      expect(result.errors).toEqual([])
      for (const pkg of EXIT_PACKAGES) expect(result.lines.some((line) => line.startsWith(`mutation policy: T-P2-EXIT: ${pkg} attested at the exit's input hash`))).toBe(true)
      expect(result.lines).toContain(`mutation policy: T-P2-EXIT: the front refusal-guard census is complete at ${pgit(repo.root, ["rev-parse", "HEAD"]).slice(0, 12)} (D-16)`)
    })

    it("exit-census: with no census record on the ledger the census is missing, so an exit with every attestation green still fails", () => {
      const repo = policyRepo()
      attestAll(repo, pgit(repo.root, ["rev-parse", "HEAD"]))
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-EXIT-p2-exit"])
      const result = policy(repo)
      expect(result.status).toBe(1)
      // T-P2-155's reader (scripts/mutation-guard-census.mjs) looks for a published guard-census record at HEAD's front input hash.
      expect(CENSUS_TASK).toBe("T-P2-155")
      expect(result.errors).toEqual([
        expect.stringMatching(/^mutation policy: T-P2-EXIT: the front refusal-guard census is missing: no published guard-census record of front on mutation-ledger at the input hash [0-9a-f]{12} \(T-P2-155; file a census job at this commit\)$/),
      ])
      expect(censused(repo, { census: () => "3 guard mutants survive" }).errors).toEqual(["mutation policy: T-P2-EXIT: 3 guard mutants survive"])
      // Not an exit: no census is asked for.
      pgit(repo.root, ["checkout", "-q", "main"])
      expect(policy(repo).errors).toEqual([])
    })

    it("exit-scope: a whole-front attestation, a narrower or wider front scope, the front-rest scope or a missing translate fails the exit", () => {
      const at = (repo: PolicyRepo) => pgit(repo.root, ["rev-parse", "HEAD"])
      const exit = (repo: PolicyRepo) => {
        pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-EXIT-p2-exit"])
        return censused(repo)
      }
      // A full-front attestation (no recorded scope), even green, is not front-core.
      const whole = policyRepo()
      attestAll(whole, at(whole), { "front-core": { result: { ...green, scope: null } } })
      expect(exit(whole).errors).toEqual([expect.stringMatching(/^mutation policy: T-P2-EXIT: front-core has no green audit attestation .*: records no scope \(a whole-package measurement\), not front-core\)$/)])
      // A narrower scope than the committed list.
      const narrow = policyRepo()
      attestAll(narrow, at(narrow), { "front-core": { result: { ...green, scope: { name: "front-core", files: [] } } } })
      expect(exit(narrow).errors).toEqual([expect.stringMatching(/front-core has no green audit attestation .*: its front-core scope \(0 file\(s\)\) is not \.plan\/mutation-scope\.json#front-core at HEAD \(1 file\(s\)\)\)$/)])
      // The scope narrowed after the attestation by a plan-only commit (the input hash does not change).
      const moved = policyRepo()
      attestAll(moved, at(moved))
      commit(moved.root, "plan: move f.ts", { ".plan/mutation-scope.json": JSON.stringify({ "front-core": [], "front-rest": ["packages/front/src/f.ts", "packages/front/src/r.ts"] }) })
      expect(exit(moved).errors).toEqual([expect.stringMatching(/front-core has no green audit attestation .*: its front-core scope \(1 file\(s\)\) is not .*#front-core at HEAD \(0 file\(s\)\)\)$/)])
      // The advisory scope is never an attestation of front-core.
      const rest = policyRepo()
      attestAll(rest, at(rest), { "front-core": { result: { ...green, scope: { name: "front-rest", files: ["packages/front/src/r.ts"] } } } })
      expect(exit(rest).errors).toEqual([expect.stringMatching(/front-core has no green audit attestation .*: records the scope front-rest, not front-core\)$/)])
      // A scoped tsir attestation is not a whole tsir attestation.
      const scopedTsir = policyRepo()
      attestAll(scopedTsir, at(scopedTsir), { tsir: { result: { ...green, scope: FRONT_CORE } } })
      expect(exit(scopedTsir).errors).toEqual([expect.stringMatching(/tsir has no green audit attestation .*: records the scope front-core, not the whole package\)$/)])
      // Without translate.
      const noTranslate = policyRepo()
      const c = at(noTranslate)
      attest(noTranslate, "tsir", c, green)
      attest(noTranslate, "front", c, { ...green, scope: FRONT_CORE })
      expect(exit(noTranslate).errors).toEqual([expect.stringMatching(/^mutation policy: T-P2-EXIT: translate has no green audit attestation at the exit's input hash [0-9a-f]{12}$/)])
    })

    it("exit-hash: an input change after the attestation, a red or non-audit attestation, or a missing package fails the exit with a re-attestation request", () => {
      const repo = policyRepo()
      const at = pgit(repo.root, ["rev-parse", "HEAD"])
      attestAll(repo, at, { "front-core": { result: red }, translate: { manifest: { profile: "iterate" } } })
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P3-EXIT-p3-exit"])
      const result = censused(repo)
      expect(result.status).toBe(1)
      expect(result.errors).toEqual([
        expect.stringMatching(/^mutation policy: T-P3-EXIT: translate has no green audit attestation .*: profile iterate, not audit\)$/),
        expect.stringMatching(/^mutation policy: T-P3-EXIT: front-core has no green audit attestation at the exit's input hash [0-9a-f]{12} \(attestations\/front\/[0-9a-f]{40}\/[0-9a-f]{64}: red \(strict 70\.00 %\)\)$/),
      ])
      expect(result.lines.filter((line) => line.includes("filing request: re-attest"))).toHaveLength(2)

      commit(repo.root, "T-P3-EXIT: a source change", { "packages/smt/src/s.ts": "export const s = 3\n" })
      const moved = censused(repo)
      expect(moved.errors).toHaveLength(3)
      expect(moved.errors[0]).toMatch(/^mutation policy: T-P3-EXIT: tsir has no green audit attestation at the exit's input hash [0-9a-f]{12}$/)
    })

    it("exit-hash: a broken ledger entry or, with a bound, a stale attestation does not carry an exit", () => {
      const repo = policyRepo()
      const at = pgit(repo.root, ["rev-parse", "HEAD"])
      attestAll(repo, at, { tsir: { manifest: { date: "2026-11-01" } } })
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-EXIT-p2-exit"])
      expect(censused(repo).status).toBe(0)
      const bound = stalenessBound(fixtureProjection("projection-fits.json"))
      expect(censused(repo, { bound }).errors).toEqual([expect.stringMatching(/T-P2-EXIT: tsir has no green audit attestation .*: older than 7 days\)$/)])
      const frontDir = [...repo.ledger.keys()].find((dir) => dir.startsWith("attestations/front/"))!
      repo.ledger.set(frontDir, { ...repo.ledger.get(frontDir)!, integrity: ["broken"] })
      expect(censused(repo).errors).toEqual([expect.stringMatching(/T-P2-EXIT: front-core has no green audit attestation .*: broken ledger entry\)$/)])
    })

    it("a release (TSL_MUTATION_RELEASE=1) and an exit commit on a detached stack are exits; T-P1-EXIT and epic exits are not", () => {
      const repo = policyRepo()
      expect(policy(repo, { release: true }).errors).toHaveLength(4)
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P1-EXIT-p1-exit"])
      commit(repo.root, "T-P1-EXIT: report", { "docs/notes.md": "p1\n" })
      commit(repo.root, "T-FLOW-EXIT: report", { "docs/notes.md": "flow\n" })
      expect(policy(repo).status).toBe(0)
      commit(repo.root, "T-PS-EXIT: report", { "docs/notes.md": "ps\n" })
      pgit(repo.root, ["checkout", "-q", "--detach"])
      expect(policy(repo).errors.map((line) => present(line.split(":")[1]).trim())).toEqual(["T-PS-EXIT", "T-PS-EXIT", "T-PS-EXIT", "T-PS-EXIT"])
    })
  })

  describe("(d) the front scope (D-16): coverage of the committed scope file, and rule (a) scoped to front-core", () => {
    const redFront = { ...red, merged: { files: {}, testFiles: {} }, scope: FRONT_CORE }

    it("red-admit: a change to a front-rest source file does not touch a red front; a front-core, unlisted-test or test change does", () => {
      const repo = policyRepo()
      attest(repo, "front", pgit(repo.root, ["rev-parse", "HEAD"]), redFront)
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: a front-rest file", { "packages/front/src/r.ts": "export const r = 2\n" })
      const rest = policy(repo)
      expect(rest.errors).toEqual([])
      expect(rest.lines).toContain("mutation policy: front is red; the merge does not touch it")

      commit(repo.root, "T-P2-901: a front test", { "packages/front/test/f.test.ts": 'it("f2", () => {})\n' })
      expect(policy(repo).errors).toEqual([expect.stringContaining("front is red: the merge is not admitted for T-P2-901")])

      const core = policyRepo()
      attest(core, "front", pgit(core.root, ["rev-parse", "HEAD"]), redFront)
      pgit(core.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(core.root, "T-P2-901: a front-core file", { "packages/front/src/f.ts": "export const f = 2\n" })
      expect(policy(core).errors).toEqual([expect.stringContaining("front is red: the merge is not admitted for T-P2-901")])
    })

    it("rule (a) of another package still sees a front-rest change through its dependency on front's src", () => {
      const repo = policyRepo()
      attest(repo, "translate", pgit(repo.root, ["rev-parse", "HEAD"]), { ...red, merged: { files: {}, testFiles: {} } })
      pgit(repo.root, ["checkout", "-q", "-b", "tsl/T-P2-901-other"])
      commit(repo.root, "T-P2-901: a front-rest file", { "packages/front/src/r.ts": "export const r = 2\n" })
      expect(policy(repo).errors).toEqual([expect.stringContaining("translate is red: the merge is not admitted for T-P2-901")])
    })

    it("touchedPackage leaves out only the files it is told are outside the attested scope", () => {
      expect(touchedPackage("packages/front/src/r.ts", "front", [], [], ["packages/front/src/r.ts"])).toBe(false)
      expect(touchedPackage("packages/front/src/f.ts", "front", [], [], ["packages/front/src/r.ts"])).toBe(true)
      expect(touchedPackage("packages/front/src/r.ts", "front", [], [])).toBe(true)
    })

    it("scope coverage: the committed file lists every front source once; a new file in no list, a missing file or an invalid file fails the step", () => {
      const repo = policyRepo()
      const ok = policy(repo)
      expect(ok.errors).toEqual([])
      expect(ok.lines).toContain("mutation policy: scope: .plan/mutation-scope.json lists every front source file once (front-core 1, front-rest 1); front-rest is advisory and gates nothing (D-16)")

      commit(repo.root, "T-P2-901: a new front file", { "packages/front/src/n.ts": "export const n = 1\n" })
      expect(policy(repo).errors).toEqual(["mutation policy: scope: packages/front/src/n.ts is in no list of .plan/mutation-scope.json: add it to front-core (a new front source file is core by default, D-16)"])
      commit(repo.root, "T-P2-901: list it", { ".plan/mutation-scope.json": JSON.stringify({ "front-core": ["packages/front/src/f.ts", "packages/front/src/n.ts"], "front-rest": ["packages/front/src/r.ts"] }) })
      expect(policy(repo).errors).toEqual([])

      commit(repo.root, "T-P2-901: both lists", { ".plan/mutation-scope.json": JSON.stringify({ "front-core": ["packages/front/src/f.ts", "packages/front/src/n.ts"], "front-rest": ["packages/front/src/n.ts", "packages/front/src/r.ts"] }) })
      expect(policy(repo).errors).toEqual(["mutation policy: scope: .plan/mutation-scope.json: packages/front/src/n.ts is listed in both front-core and front-rest"])

      commit(repo.root, "T-P2-901: a gone file", { ".plan/mutation-scope.json": JSON.stringify({ "front-core": ["packages/front/src/f.ts", "packages/front/src/gone.ts", "packages/front/src/n.ts"], "front-rest": ["packages/front/src/r.ts"] }) })
      expect(policy(repo).errors).toEqual(["mutation policy: scope: .plan/mutation-scope.json#front-core lists packages/front/src/gone.ts, which is not a tracked source file"])

      pgit(repo.root, ["rm", "-q", ".plan/mutation-scope.json"])
      pgit(repo.root, ["commit", "-q", "-m", "T-P2-901: no scope file"])
      expect(policy(repo).errors).toEqual([expect.stringMatching(/^mutation policy: scope: \.plan\/mutation-scope\.json does not exist at [0-9a-f]{40}$/)])
    })
  })

  it("reads task ids from branches and commit subjects", () => {
    expect(taskOfBranch("tsl/T-P2-108-mutation-mainline-policy")).toBe("T-P2-108")
    expect(taskOfBranch("tsl/T-P2-EXIT-p2-exit")).toBe("T-P2-EXIT")
    expect(taskOfBranch("tsl/T-P0-04a-x")).toBe("T-P0-04a")
    expect(taskOfBranch("tsl/T-FLOW-03-x")).toBe("T-FLOW-03")
    expect(taskOfBranch("main")).toBeNull()
    expect(taskOfSubject("T-P2-108-F2: slice")).toBe("T-P2-108-F2")
    expect(taskOfSubject("plan(claim): T-P2-108 x")).toBeNull()
  })

  it("the step reads a release from TSL_MUTATION_RELEASE=1 only", () => {
    const root = policyRepo().root
    const errors: string[] = []
    const step = (env: Record<string, string>) => runPolicyStep({ root, env, versions: VERSIONS, now: NOW, log: () => {}, error: (line: string) => errors.push(line) })
    expect(step({ TSL_MUTATION_RELEASE: "1" })).toBe(1)
    expect(errors).toHaveLength(4)
    for (const [i, pkg] of EXIT_PACKAGES.entries()) expect(errors[i]).toMatch(new RegExp(`^mutation policy: release: ${pkg} has no green audit attestation`))
    expect(errors[3]).toMatch(/^mutation policy: release: the front refusal-guard census is missing/)
    errors.length = 0
    expect(step({})).toBe(0)
    expect(step({ TSL_MUTATION_RELEASE: "0" })).toBe(0)
    expect(errors).toEqual([])
  })

  it("the step fails on an unreadable TSL_MUTATION_PR_EVIDENCE", () => {
    const errors: string[] = []
    expect(runPolicyStep({ root: policyRepo().root, env: { TSL_MUTATION_PR_EVIDENCE: "/nonexistent/pr.json" }, log: () => {}, error: (line: string) => errors.push(line) })).toBe(1)
    expect(errors[0]).toContain("TSL_MUTATION_PR_EVIDENCE /nonexistent/pr.json does not read as JSON")
  })
})
