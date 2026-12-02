/**
 * T-P2-16 (DoD 45): the mutation gate's pure rules, from stryker.config.gate.mjs, and (T-P2-70) the step
 * scripts/check-steps/65-mutation.mjs run with a fake Stryker run. This file starts no process; it is in
 * SPAWNING_TESTS only because the step it imports can (rule (d) of tests/vitest-projects.test.ts is static).
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  BREAK,
  IGNORE_STATIC,
  MODES,
  PACKAGES,
  STATIC_REASON,
  consistencyFailures,
  ignoreStaticFailures,
  mutatedByPackage,
  reportPath,
  staticIgnored,
  titleLiterals,
} from "../stryker.config.gate.mjs"
import { run as runStep } from "../scripts/check-steps/65-mutation.mjs"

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
  const all = { ...Object.fromEntries(Object.entries(tests).map(([pkg, text]) => [`packages/${pkg}/test/nested/a.test.ts`, text])), ...files }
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

describe("translate's score leaves static mutants out and counts them (T-P2-70)", () => {
  it("only translate runs with ignoreStatic, read from the one IGNORE_STATIC table", async () => {
    expect(IGNORE_STATIC).toEqual(["translate"])
    for (const pkg of PACKAGES) {
      const config = await strykerConfigFor(pkg)
      expect([pkg, config.ignoreStatic]).toEqual([pkg, pkg === "translate"])
      // Stryker refuses ignoreStatic without per-test coverage (options-validator.js).
      expect(config.coverageAnalysis).toBe("perTest")
      expect(config.jsonReporter).toEqual({ fileName: reportPath(pkg) })
    }
  })

  it("rejects an IGNORE_STATIC entry that is not a measured package, or is listed twice", () => {
    expect(ignoreStaticFailures(["translate"])).toEqual([])
    expect(ignoreStaticFailures([])).toEqual([])
    expect(ignoreStaticFailures(["smt", "translate", "translate"])).toEqual([
      'IGNORE_STATIC lists "smt", which is not a measured package (tsir, front, translate)',
      'IGNORE_STATIC lists "translate" twice',
    ])
    expect(ignoreStaticFailures("translate")).toEqual(["IGNORE_STATIC is not an array of package names"])
  })

  it("the consistency check reports an inconsistent IGNORE_STATIC table with the skip list's failures", () => {
    const consistent = fixtureRoot({ tsir: [], front: [], translate: [] })
    expect(consistencyFailures(consistent)).toEqual([])
    expect(consistencyFailures(consistent, ["translator"])).toEqual([
      'IGNORE_STATIC lists "translator", which is not a measured package (tsir, front, translate)',
    ])
    expect(consistencyFailures(fixtureRoot(undefined), ["x"])).toEqual([
      'IGNORE_STATIC lists "x", which is not a measured package (tsir, front, translate)',
      "stryker.config.skip.json is missing",
    ])
    expect(consistencyFailures(fixtureRoot("{"), ["x"])[1]).toMatch(/^stryker\.config\.skip\.json does not parse: /)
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

  describe("check-step 65 cites the Ignored count after each translate run", () => {
    const staticMutant = { id: "1", mutatorName: "m", location: {}, status: "Ignored", statusReason: STATIC_REASON }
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

    it("prints the static mutants a translate run left out, and no count for tsir or front", () => {
      const result = nightly((pkg, root) => {
        if (pkg === "translate") writeReport(root, pkg, JSON.stringify({ files: { "a.ts": { mutants: [staticMutant, staticMutant, { ...staticMutant, status: "Killed" }] } } }))
        return 0
      })
      expect(result.calls).toEqual([["tsir", undefined, true], ["front", undefined, true], ["translate", undefined, true]])
      expect(result.out).toEqual([
        "mutation gate: tsir (all sources) exit 0",
        "mutation gate: front (all sources) exit 0",
        "mutation gate: translate (all sources) exit 0",
        "mutation gate: translate score excludes 2 only-static mutant(s) (ignoreStatic, reported as Ignored)",
      ])
      expect(result.err).toEqual([])
      expect(result.status).toBe(0)
    })

    it("fails when a translate run leaves no readable report, and never reads a previous run's report as its own", () => {
      const stale = (root: string): void => writeReport(root, "translate", JSON.stringify({ files: { "a.ts": { mutants: [staticMutant] } } }))
      const result = nightly(() => 0, stale)
      expect(result.out.some((line) => line.includes("score excludes"))).toBe(false)
      expect(result.err).toHaveLength(1)
      expect(result.err[0]).toMatch(/^mutation gate: translate runs with ignoreStatic, but its report \.reports\/tmp\/stryker\/translate\/mutation\.json is unreadable \(/)
      expect(result.status).toBe(1)

      const garbled = nightly((pkg, root) => (pkg === "translate" && writeReport(root, pkg, "{"), 0))
      expect(garbled.err).toHaveLength(1)
      expect(garbled.status).toBe(1)
    })

    it("a failing run still fails the step after its count is printed", () => {
      const result = nightly((pkg, root) => (pkg === "translate" ? (writeReport(root, pkg, JSON.stringify({ files: {} })), 1) : 0))
      expect(result.out.slice(-2)).toEqual(["mutation gate: translate (all sources) exit 1", "mutation gate: translate score excludes 0 only-static mutant(s) (ignoreStatic, reported as Ignored)"])
      expect(result.status).toBe(1)
    })
  })
})
