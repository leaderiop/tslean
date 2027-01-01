import path from "node:path"
import { describe, expect, it } from "vitest"
import { NOT_ASKED } from "../scripts/lib/gate-not-asked.mjs"
import { ALWAYS, asksFor, CHECKS, MAKERS, matchesAny, pick } from "../scripts/lib/gate-rules.mjs"
import { staticImports, worktree } from "../scripts/lib/test-record.mjs"
import { outputOf } from "./support/run-command.mjs"

/**
 * A row of the gate's table that names a source file asks for each file that this one loads, or says in scripts/lib/gate-not-asked.mjs why a change of it cannot move the result
 * (T-P6-838). In T-P6-834 a function left `packages/cli/src/corpus.ts` for a file of its own, and no check would have been asked for by a change of that one.
 *
 * An import is `import`, `export … from` and `import("…")` with a fixed text, of a path or of a package of ours; `import type` loads nothing. The files that a row names by
 * their whole path are walked, and from each file that these load on, as long as the row has it: also what it has through a folder. A reason ends the walk at its import, and another way
 * to the same file is asked about for itself.
 *
 * What this does not find:
 * - what a file loads that the row has only through a folder or a `*`, and that no named file leads to. Each was looked at once by hand on 2027-01-01, and what was missing in `outcomes`, `emission`, `library`,
 *   `generality-proofs` and `throw-free` was added. What is left: the rows that see the front end and the translator only through the committed corpus, and say so; those that read
 *   test files as text, or run the changed ones; and packages/smt and packages/drt behind the command line in `generality-census` and `qadi-e2e`, which the sentinel runs on every main;
 * - a file that is read, or started as a program, by its path. Tests have a record of that (`scripts/check-gate-readers.mjs`), and generators one of their own. The programs that the
 *   check-steps of the rows start were followed by hand on 2027-01-01, and what was missing in `outcomes` and `legacy-determinism` was added;
 * - an `import()` of a path that the program makes, as in `scripts/tsl-census.mjs`, `scripts/tsl-census-e2e.mjs` and `scripts/bench-front.mjs`, and what `createRequire`,
 *   `import.meta.resolve` or `new URL(…, import.meta.url)` leads to.
 */

const ROOT = path.resolve(import.meta.dirname, "..")
type Tree = Pick<ReturnType<typeof worktree>, "text" | "state">
type Row = { readonly name: string; readonly list: readonly string[]; readonly asks: (file: string) => boolean }

/** A file that no row knows asks for every check, so each row has it. */
const ROWS: readonly Row[] = [
  ...CHECKS.flatMap(({ name, when }) => (when === ALWAYS ? [] : [{ name, list: when as readonly string[], asks: (file: string) => pick([file]).some(({ check }) => check.name === name) }])),
  ...MAKERS.flatMap((maker) => (maker.reads === undefined ? [] : [{ name: `made by ${maker.run.at(-1)}`, list: maker.reads, asks: (file: string) => asksFor(maker, [file]) }])),
]

/** The pairs of `NOT_ASKED`, as `row: from -> to`. */
const WITH_A_REASON = NOT_ASKED.flatMap(({ row, from, to }) => to.map((file) => `${row}: ${from} -> ${file}`))

/** Each import, as `row: from -> to`, that leads from a named file to one that the row does not have; those with a reason are in `used`. */
function unasked(tree: Tree, rows = ROWS): { readonly open: string[]; readonly used: Set<string> } {
  const known = new Map<string, Map<string, boolean>>()
  const importsOf = (file: string): string[] => {
    staticImports(tree as ReturnType<typeof worktree>, file, known)
    return [...known.get(file)!.keys()].filter((to) => to !== file)
  }
  const reasons = new Set(WITH_A_REASON)
  const open: string[] = []
  const used = new Set<string>()
  for (const { name, list, asks } of rows) {
    const walked = new Set(list.filter((file) => /\.(?:ts|mjs)$/.test(file) && !file.includes("*")))
    for (const from of walked)
      for (const to of importsOf(from)) {
        const pair = `${name}: ${from} -> ${to}`
        if (asks(to)) {
          if (/\.(?:ts|mjs)$/.test(to)) walked.add(to)
          continue
        }
        if (reasons.has(pair)) used.add(pair)
        else open.push(pair)
      }
  }
  return { open, used }
}

describe("a file that a named file loads is asked for too (T-P6-838)", () => {
  const tree = worktree(ROOT)

  it("each import of a named file is one that the row has, or has a reason", () => {
    const { open, used } = unasked(tree)
    expect(open, "add the file to the row in scripts/lib/gate-rules.mjs; or, where no change of it can move the result, say why in scripts/lib/gate-not-asked.mjs").toEqual([])
    expect(WITH_A_REASON.filter((pair) => !used.has(pair)), "a reason for an import that is gone, or that the row has now").toEqual([])
  })

  it("each path of the table names a file there is", () => {
    const files = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT }).split("\n")
    expect(ROWS.flatMap(({ name, list }) => list.filter((pattern) => !files.some((file) => matchesAny([pattern], file))).map((pattern) => `${name}: ${pattern}`))).toEqual([])
  })

  it("the walk goes on through a file that the row has by its folder", () => {
    const texts: Record<string, string> = { "a/named.ts": 'import "../b/had.ts"\n', "b/had.ts": 'import { c } from "../c/not-had.ts"\nimport "./named-too.ts"\n', "b/named-too.ts": 'import "./had.ts"\n', "c/not-had.ts": 'import "./behind.ts"\n', "c/behind.ts": "" }
    const made: Tree = { text: (file) => texts[file] ?? null, state: (file) => (file in texts ? `100644 ${"0".repeat(40)}` : "") }
    const list = ["a/named.ts", "b/"]
    expect(unasked(made, [{ name: "row", list, asks: (file) => matchesAny(list, file) }]).open).toEqual(["row: b/had.ts -> c/not-had.ts"])
  })

  it("a function that leaves a named file for a new one is seen, in each row that names the old one", () => {
    const [from, to] = ["packages/cli/src/corpus.ts", "packages/cli/src/moved.ts"]
    const moved: Tree = {
      text: (file) => (file === to ? "export const a = 1\n" : file === from ? `${tree.text(file)}\nexport { a } from "./moved.ts"\n` : tree.text(file)),
      state: (file) => (file === to ? `100644 ${"0".repeat(40)}` : tree.state(file)),
    }
    const rows = ROWS.filter(({ list, asks }) => list.includes(from) && !asks(to)).map(({ name }) => `${name}: ${from} -> ${to}`)
    expect(rows.length).toBeGreaterThan(3)
    expect(unasked(moved).open).toEqual(rows)
  })
})
