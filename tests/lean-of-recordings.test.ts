import { describe, expect, it } from "vitest"
import { compiled, programText, refusedNames, verdict } from "../scripts/lean-of-recordings.mjs"
import { runCommand } from "./support/run-command.mjs"
import { sharedLean } from "./support/shared-lean.mjs"

await sharedLean("TsLean")

/** T-P6-722: `scripts/lean-of-recordings.mjs`, which each night lets Lean compile all that we call translated. */
const REPO = new URL("..", import.meta.url).pathname

describe("the text of a program", () => {
  it("has each module after those it imports, and the imports of the library once", () => {
    const files = { "A.lean": "import TsLean\nimport P.B\nopen TsLean\n\ndef a := P.b", "P/B.lean": "import TsLean\nimport TsLean.Value\ndef P.b := 1", "P/Oracle.lean": "def no := 1", "a.json": "{}" }
    expect(programText(files)).toBe("import TsLean\nimport TsLean.Value\n\nsection\ndef P.b := 1\nend\n\nsection\nopen TsLean\n\ndef a := P.b\nend\n")
    expect(programText({ "A.lean": "import TsLean\n" })).toBeNull()
  })
})

describe("the verdict", () => {
  const refused = [{ of: "t", programs: 1, error: /^timeout/, why: "too large" }]
  const large = { name: "large", askers: ["t", "t"], errors: ["timeout 1", "timeout 2"] }
  const good = { name: "good", askers: ["u"], errors: [] }

  it("is good when Lean refuses what is named, and only that", () => {
    expect(verdict([good, large], refused)).toEqual([])
  })

  it.each([
    ["another error of a named one", { ...large, errors: ["timeout", "type mismatch"] }],
    ["the named error of another program", { ...large, askers: ["u"] }],
    ["a program that another test asks for too", { ...large, askers: ["t", "u"] }],
  ])("names a refused program: %s", (_, row) => {
    expect(verdict([large, { ...row, name: "bad" }], refused)).toEqual([expect.stringMatching(/^Lean refuses bad: timeout/)])
  })

  it("names an entry with another number of programs; after a part of them, only with more", () => {
    expect(verdict([good], refused)).toEqual([expect.stringContaining("refuses 0 programs of t, and REFUSED says 1")])
    expect(verdict([good], refused, true)).toEqual([])
    for (const partial of [false, true]) expect(verdict([large, large], refused, partial)).toEqual([expect.stringContaining("refuses 2 programs of t, and REFUSED says 1")])
  })
})

describe("the run", { timeout: 600_000 }, () => {
  it("gives each program the errors of its own", async () => {
    const program = (name: string, text: string) => ({ name, askers: [name], text: `import TsLean\n${text}\n` })
    const results = await compiled([program("a", "def a : Nat := 1"), program("b", `def b : Nat := "x"`), program("c", "def c : Nat := 2")], 2)
    expect(results.map(({ name, errors }: { readonly name: string; readonly errors: readonly string[] }) => [name, errors.length])).toEqual([["a", 0], ["b", 1], ["c", 0]])
    expect(results[1]?.errors[0]).toMatch(/^Type mismatch/)
  })

  it("a named error beside an allowed one is an error of its own, and the program is refused", async () => {
    const slow = "set_option maxHeartbeats 1 in\ntheorem slow : (List.range 500).length = 500 := by decide"
    const program = (text: string) => ({ name: "large", askers: ["t"], text: `import TsLean\n${text}\n` })
    const refused = [{ of: "t", programs: 1, error: /^\(deterministic\) timeout at /, why: "too large" }]
    const [allowed, both] = await compiled([program(slow), program(`${slow}\ndef a (x : Nat) : Nat := x.foo`)], 2)
    expect(verdict([allowed], refused)).toEqual([])
    expect(both.errors).toHaveLength(2)
    expect(verdict([both], refused)).toEqual([expect.stringMatching(/^Lean refuses large: .*Invalid field `foo`/), expect.stringContaining("refuses 0 programs of t")])
  })

  it("names the module names that Lean does not take, whatever part it is", async () => {
    expect(await refusedNames(["P.A", "P.Nul_", "P.Console"])).toEqual([])
    const refused = await refusedNames(["P.A", "P.Nul", "P.com1.B"])
    expect(refused).toHaveLength(2)
    expect(refused.join("\n")).toMatch(/module name 'P\.Nul' is not portable.*\n.*module name 'P\.com1\.B' is not portable/)
  })

  it("asks Lean for the programs that --only names, and says when there is none", () => {
    const run = (...args: string[]) => runCommand("node", ["scripts/lean-of-recordings.mjs", ...args], { cwd: REPO })
    const found = run("--only", "closure-at-its-place", "--jobs", "1")
    expect(found.stdout).toMatch(/Lean accepts 1 of 1 programs; 0 failure\(s\)/)
    expect(found.code).toBe(0)
    expect(run("--only", "no such program").code).toBe(2)
  })
})
