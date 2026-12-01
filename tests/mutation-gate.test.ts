/**
 * T-P2-16 (DoD 45): the mutation gate's pure rules, from stryker.config.gate.mjs. The Stryker run itself is the
 * nightly / PR-scoped mode of scripts/check-steps/65-mutation.mjs; this file starts no process.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { BREAK, MODES, PACKAGES, consistencyFailures, mutatedByPackage } from "../stryker.config.gate.mjs"

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

/** A throwaway repository root with a skip list and one test file per package. */
const fixtureRoot = (skip: unknown, tests: Record<string, string> = {}): string => {
  const root = mkdtempSync(path.join(tmpdir(), "mutation-gate-"))
  roots.push(root)
  if (skip !== undefined) writeFileSync(path.join(root, "stryker.config.skip.json"), typeof skip === "string" ? skip : JSON.stringify(skip))
  for (const [pkg, text] of Object.entries(tests)) {
    mkdirSync(path.join(root, "packages", pkg, "test", "nested"), { recursive: true })
    writeFileSync(path.join(root, "packages", pkg, "test", "nested", "a.test.ts"), text)
  }
  return root
}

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

  it("accepts a skip list whose names occur in a package test, verbatim or as an escaped string literal", () => {
    const root = fixtureRoot(
      { tsir: ["outer > reads `x` once"], front: ['outer > says "hi"'], translate: [] },
      { tsir: 'it("reads `x` once", () => {})', front: 'it("says \\"hi\\"", () => {})' },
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
    const root = fixtureRoot({ tsir: ["d > kept"], front: ["d > renamed"], translate: ["d > kept"] }, { tsir: 'it("kept")', front: 'it("kept")' })
    expect(consistencyFailures(root)).toEqual([
      'stryker.config.skip.json: front skips "d > renamed", which no test of packages/front/test defines',
      'stryker.config.skip.json: translate skips "d > kept", which no test of packages/translate/test defines',
    ])
  })
})
