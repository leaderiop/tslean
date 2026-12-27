import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { indexMaps, lakeFailures } from "../src/pipeline/locate.ts"

/* T-P6-419: `TsLean` brought the whole of Lean in until 2026-12, so a proof with a program of the compiler in it may have used it
 * without an import. `verify` names the line to add. The messages are those of Lean 4.34.0. */
const layout = { tsconfig: "tsconfig.json", sourceRoot: ".", scope: ".", leanRoot: "R", provenance: null }
const HINT = "add `import Lean` at the top of the file"
let dir = ""
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), "tsl-missing-import-")) })
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const messageOf = (message: string, text = "import R.Index\n", file = "P.lean"): string => {
  mkdirSync(join(dir, file, ".."), { recursive: true })
  writeFileSync(join(dir, file), text)
  const failures = lakeFailures({ exit: 1, lines: [], diagnostics: [{ file, line: 1, column: 1, severity: "error", message }] }, dir, indexMaps([], new Map()), layout)
  expect(failures).toHaveLength(1)
  return failures[0]!.message
}
const TACTIC = "Unknown constant `Lean.Elab.Tactic.Tactic`"

describe("a proof that needs `import Lean`", () => {
  it.each([
    TACTIC,
    "Unknown identifier `Lean.Meta.Simp.Simproc`",
    "unknown namespace `Lean.Elab.Tactic`",
    "Application type mismatch: The argument\n  x\nhas type\n  Lean.TSyntax `ident\nbut is expected to have type\n  Lean.TSyntax `Lean.Parser.Tactic.rcasesPatLo",
  ])("%s: the first line, and the line to add", (message) => {
    const said = messageOf(message)
    expect(said.startsWith(`${message.split("\n")[0]} (`)).toBe(true)
    expect(said).toContain(HINT)
  })
  it.each([
    "Unknown identifier `double`",
    "Unknown identifier `Leaner.x`",
    "Tactic `rfl` failed: The left-hand side\n  Lean.Order.bot",
    "unsolved goals\nx : Nat",
    // It says so itself.
    "to use this command, include `import Lean.Elab.Command`",
  ])("%s: nothing is added", (message) => {
    expect(messageOf(message)).toBe(message.split("\n")[0])
  })
  it("of the elaborator, it says too that the audit refuses such a proof; of the rest, it does not", () => {
    for (const name of ["Lean.Elab.Tactic.TacticM", "Lean.Meta.Simp.Simproc"]) expect(messageOf(`Unknown identifier \`${name}\``)).toContain("the audit accepts no elaborator and no simproc in a proof")
    expect(messageOf("Unknown identifier `Lean.Data.Trie`")).toMatch(/top of the file\)$/)
  })
  it("a file that has the import, a generated file, and a file that cannot be read get no such advice", () => {
    for (const line of ["import Lean", "public import Lean", "import Lean -- the compiler"]) expect(messageOf(TACTIC, `import R.Index\n${line}\n`)).toBe(TACTIC)
    expect(messageOf(TACTIC, "import Lean.Data.Json\n")).toContain(HINT)
    expect(messageOf(TACTIC, "import TsLean\n", "R/Index.lean")).toBe(TACTIC)
    expect(lakeFailures({ exit: 1, lines: [], diagnostics: [{ file: "Gone.lean", line: 1, column: 1, severity: "error", message: TACTIC }] }, dir, indexMaps([], new Map()), layout)[0]!.message).toBe(TACTIC)
  })
})
