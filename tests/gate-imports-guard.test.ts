import path from "node:path"
import { describe, expect, it } from "vitest"
import { ALWAYS, asksFor, CHECKS, MAKERS, matchesAny, pick } from "../scripts/lib/gate-rules.mjs"
import { staticImports, worktree } from "../scripts/lib/test-record.mjs"
import { outputOf } from "./support/run-command.mjs"

/**
 * A row of the gate's table that names a source file asks for each file that this one loads, or says here why a change of it cannot move the result
 * (T-P6-838). In T-P6-834 a function left `packages/cli/src/corpus.ts` for a file of its own, and no check would have been asked for by a change of that one.
 *
 * An import is `import`, `export … from` and `import("…")` with a fixed text, of a path or of a package of ours; `import type` loads nothing. The files that a row names by
 * their whole path are walked, and from each file that the row has because of them on. A reason ends the walk at its import, and another way to the same file is asked about for itself.
 *
 * What this does not find:
 * - what a file loads that the row has only through a folder or a `*`. Each was looked at once by hand on 2027-01-01, and what was missing in `outcomes`, `emission`, `library`,
 *   `generality-proofs` and `throw-free` was added. What is left: the rows that see the front end and the translator only through the committed corpus, and say so; those that read
 *   test files as text, or run the changed ones; and packages/smt and packages/drt behind the command line in `generality-census` and `qadi-e2e`, which the sentinel runs on every main;
 * - a file that is read, or started as a program, by its path. Tests have a record of that (`scripts/check-gate-readers.mjs`), and generators one of their own.
 */

const ROOT = path.resolve(import.meta.dirname, "..")
type Tree = Pick<ReturnType<typeof worktree>, "text" | "state">
type Row = { readonly name: string; readonly list: readonly string[]; readonly asks: (file: string) => boolean }

/** A file that no row knows asks for every check, so each row has it. */
const ROWS: readonly Row[] = [
  ...CHECKS.flatMap(({ name, when }) => (when === ALWAYS ? [] : [{ name, list: when as readonly string[], asks: (file: string) => pick([file]).some(({ check }) => check.name === name) }])),
  ...MAKERS.flatMap((maker) => (maker.reads === undefined ? [] : [{ name: `made by ${maker.run.at(-1)}`, list: maker.reads, asks: (file: string) => asksFor(maker, [file]) }])),
]

const LIMIT = "it starts the program again under a limit on its memory, and gives it nothing: what the program answers is the same with and without it"
const DEFERRED = "it is part of the harness that the mutants change or of what that stands on, and until the development is done a change there asks for no mutants (D-21)"
const FRACTION = "only `fractionParts`, the one form that a number has: packages/tsir/test/value.property.test.ts holds it, and every change of the file runs that"

/** The row, who imports what, and why a change of that cannot move the result of the row or does not ask for it. */
const REASONS: readonly { readonly row: string; readonly from: string; readonly to: readonly string[]; readonly why: string }[] = [
  { row: "recorded-tsir", from: "scripts/record-tsir.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "recorded-tsir", from: "scripts/record-tsir.mjs", to: ["scripts/lib/check-slots.mjs"], why: "it only answers whether the run has a low weight, and by that the number of workers; a recording is the same with one" },
  { row: "outcomes", from: "scripts/gen-tsir-goldens.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "emission", from: "scripts/gen-loop-examples.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "throw-free", from: "scripts/throw-free.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  { row: "drt-mutation", from: "scripts/drt-mutation.mjs", to: ["scripts/lib/memory-limit.mjs"], why: LIMIT },
  ...["library", "made by scripts/gen-lean-grids.mjs"].map((row) => ({ row, from: "scripts/lib/fraction-literal.mjs", to: ["packages/tsir/src/value.ts"], why: FRACTION })),
  { row: "support-readers", from: "packages/drt/test/unknown-lean.ts", to: ["packages/tsir/src/index.ts"], why: "the row runs the tests of other packages that use this helper. They are in packages/translate, and packages/tsir/src/ asks for its whole suite" },
  { row: "throw-free", from: "packages/front/src/lower/receiver-mutation.ts", to: ["packages/front/src/diagnostics.ts"], why: "the texts of TSL-E313 and TSL-E314: which function throws is decided before a refusal gets its words" },
  { row: "throw-free", from: "packages/front/src/lower/receiver-mutation.ts", to: ["packages/front/src/tsir-scope.ts"], why: "only `localSourceName`, the name of a local in the message of a refusal" },
  { row: "drt-mutation", from: "scripts/drt-mutation.mjs", to: ["packages/cli/src/commands/drt.ts", "packages/cli/src/pipeline/drt-corpus.ts"], why: DEFERRED },
  { row: "drt-mutation", from: "scripts/lib/drt-mutant-run.mjs", to: ["packages/cli/src/lean/index.ts", "packages/cli/src/pipeline/layout.ts", "packages/drt/src/report.ts"], why: DEFERRED },
  { row: "drt-mutation", from: "scripts/lib/drt-mutation-key.mjs", to: ["packages/cli/src/pipeline/drt-corpus.ts", "packages/cli/src/pipeline/layout.ts", "packages/tsir/src/goldens.ts"], why: DEFERRED },
  { row: "drt-mutation", from: "scripts/lib/drt-goldens.mjs", to: ["packages/tsir/src/canonical.ts", "packages/tsir/src/goldens.ts"], why: DEFERRED },
  {
    row: "drt-mutation", from: "packages/cli/test/support/drt-post-state-program.ts",
    to: ["packages/drt/src/index.ts", "packages/translate/src/index.ts", "packages/cli/src/lean/index.ts", "packages/cli/src/corpus.ts", ...["translation", "drt-corpus", "oracle-build", "layout"].map((name) => `packages/cli/src/pipeline/${name}.ts`)],
    why: DEFERRED,
  },
]
const WITH_A_REASON = REASONS.flatMap(({ row, from, to }) => to.map((file) => `${row}: ${from} -> ${file}`))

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
        if (asks(to)) continue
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
    expect(open, "add the file to the row in scripts/lib/gate-rules.mjs; or, where no change of it can move the result, say why in REASONS").toEqual([])
    expect(WITH_A_REASON.filter((pair) => !used.has(pair)), "a reason for an import that is gone, or that the row has now").toEqual([])
  })

  it("each path of the table names a file there is", () => {
    const files = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT }).split("\n")
    expect(ROWS.flatMap(({ name, list }) => list.filter((pattern) => !files.some((file) => matchesAny([pattern], file))).map((pattern) => `${name}: ${pattern}`))).toEqual([])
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
