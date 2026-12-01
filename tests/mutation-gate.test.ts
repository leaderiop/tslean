/**
 * T-P2-16 (DoD 45): the mutation gate's pure rules, from stryker.config.gate.mjs. The Stryker run itself is the
 * nightly / PR-scoped mode of scripts/check-steps/65-mutation.mjs; this file starts no process.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { BREAK, MODES, PACKAGES, consistencyFailures, mutatedByPackage, titleLiterals } from "../stryker.config.gate.mjs"

const roots: string[] = []
afterEach(() => {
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
