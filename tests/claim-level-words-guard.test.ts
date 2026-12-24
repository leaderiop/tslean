import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* T-TRK-56 (C08.6; D-08 §Verification): the level is the claim, and `packages/cli/src/claims.ts` alone produces it. A
 * producer (SMT, DRT) returns what it measured and spells no level word; in the CLI no module but `claims.ts` builds a
 * `level`, `verdict` or `status` from a literal level. This is a text scan, line by line, comments included: the two
 * patterns are the ones of D-08 and of .tasks/reports/CLAIM-exit.md §3. */

const REPO = resolve(import.meta.dirname, "..")

interface Rule {
  readonly roots: readonly string[]
  readonly pattern: RegExp
  readonly owner: string | null
}

const PRODUCERS: Rule = { roots: ["packages/smt/src", "packages/drt/src"], pattern: /"(PROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"/, owner: null }
const CLI: Rule = {
  roots: ["packages/cli/src"],
  pattern: /(level|verdict|status):\s*"(PROVEN|UNPROVEN|BOUNDED|TESTED|REFUTED|ASSUMED)"/,
  owner: "packages/cli/src/claims.ts",
}

const hitsOf = (rule: Rule, file: string, source: string): readonly string[] =>
  file === rule.owner ? [] : source.split("\n").flatMap((text, i) => (rule.pattern.test(text) ? [`${file}:${i + 1}: ${text.trim()}`] : []))

/** Every file under a root, whatever its extension (as `grep -r` reads them). A missing root throws: the guard never passes on nothing. */
const filesOf = (root: string): readonly string[] =>
  readdirSync(join(REPO, root), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(REPO.length + 1))

const scan = (rule: Rule): readonly string[] => rule.roots.flatMap(filesOf).flatMap((f) => hitsOf(rule, f, readFileSync(join(REPO, f), "utf8")))

describe("claims.ts alone spells a claim level (D-08)", () => {
  it("no source of packages/smt or packages/drt spells a level word", () => {
    expect(scan(PRODUCERS)).toEqual([])
  })

  it("no source of packages/cli but claims.ts builds a level, a verdict or a status from a level word", () => {
    expect(scan(CLI)).toEqual([])
  })

  it("the scan reads the producers and the CLI, nested directories included", () => {
    expect(PRODUCERS.roots.flatMap(filesOf)).toEqual(expect.arrayContaining(["packages/smt/src/index.ts", "packages/drt/src/schema.ts"]))
    expect(CLI.roots.flatMap(filesOf)).toEqual(expect.arrayContaining(["packages/cli/src/claims.ts", "packages/cli/src/commands/verify.ts"]))
  })

  it.each(["PROVEN", "BOUNDED", "TESTED", "REFUTED", "ASSUMED"])("a planted %s is reported with its place", (word) => {
    const producer = `export const a = 1\n  readonly before: "${word}"`
    expect(hitsOf(PRODUCERS, "packages/drt/src/schema.ts", producer)).toEqual([`packages/drt/src/schema.ts:2: readonly before: "${word}"`])
    for (const field of ["level", "verdict", "status"]) {
      expect(hitsOf(CLI, "packages/cli/src/commands/drt.ts", `return { ${field}: "${word}" }`)).toHaveLength(1)
    }
  })

  it("UNPROVEN is a level the CLI rule knows, and claims.ts is the one owner", () => {
    const line = `return { level: "UNPROVEN", reason }`
    expect(hitsOf(CLI, "packages/cli/src/report.ts", line)).toHaveLength(1)
    expect(hitsOf(CLI, "packages/cli/src/claims.ts", line)).toEqual([])
    // the owner is that one path, not every file of that name
    expect(hitsOf(CLI, "packages/cli/src/commands/claims.ts", line)).toHaveLength(1)
  })
})
