import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { JUDGE, withCompiledJudge } from "../src/lean/judge.ts"

/* T-P6-808: the introspection asks for the theorems of the proof library in an order that costs little. Here each library is asked in
 * that way and in the way before it, which looked up the module of every constant first. Which module a constant is from is Lean's
 * own table in both, so nothing that a library calls itself can make a difference. */

const REPO = resolve(import.meta.dirname, "../../..")

const SOURCES: Record<string, string> = {
  // Declares an axiom of Lean again as a theorem. Lean keeps the module that had the name first.
  Again: "prelude\nimport Init.Prelude\nnamespace Lean\ntheorem «trustCompiler» : True := True.intro\nend Lean\ntheorem Again.own : True := True.intro\n",
  OnAgain: "import Again\ntheorem OnAgain.t : True := trivial\n",
  // A theorem and an axiom that are called like something of Lean's.
  Hidden: "theorem Nat.hiddenHere : (1 : Nat) = 1 := rfl\naxiom Lean.hiddenAxiom : (1 : Nat) = 2\ntheorem Init.restsOnIt : (1 : Nat) = 2 := Lean.hiddenAxiom\n",
  // A module that is called like one of Lean's.
  "Lean.Own": "theorem Lean.Own.t : True := trivial\ntheorem OnNamed.notMine : True := trivial\n",
  OnNamed: "import Lean.Own\ntheorem OnNamed.mine : True := OnNamed.notMine\n",
  // `sorry` in a module that is no part of the proofs.
  Beside: "theorem Beside.open_ : (1 : Nat) = 2 := sorry\n",
  OnBeside: "import Beside\ntheorem OnBeside.t : (1 : Nat) = 2 := Beside.open_\n",
  // A private theorem, those that Lean makes for a type and a function, a submodule, and another library whose name begins alike.
  "Parts.More": "theorem Parts.More.t : True := trivial\n",
  Parts: "import Parts.More\nprivate theorem secret : True := trivial\nstructure Parts.S where\n  a : Nat\n  b : Nat\ndef Parts.f : Nat → Nat\n  | 0 => 0\n  | n + 1 => Parts.f n\ntheorem Parts.f0 : Parts.f 0 = 0 := by simp [Parts.f]\ntheorem Parts.t : True := secret\n",
  PartsNot: "import Parts\ntheorem PartsNot.t : True := Parts.t\n",
}

/** By the library that is asked for: the libraries that are loaded, and what has to be among its theorems and what not. */
const ROWS: readonly (readonly [string, readonly string[], readonly string[], readonly string[]])[] = [
  ["Again", ["OnAgain"], ["Again.own"], ["Lean.trustCompiler", "OnAgain.t"]],
  ["OnAgain", ["OnAgain"], ["OnAgain.t"], ["Lean.trustCompiler", "Again.own"]],
  ["Hidden", ["Hidden"], ["Nat.hiddenHere", "Init.restsOnIt"], ["Lean.hiddenAxiom"]],
  ["OnNamed", ["OnNamed"], ["OnNamed.mine"], ["OnNamed.notMine", "Lean.Own.t"]],
  ["Lean.Own", ["OnNamed"], ["OnNamed.notMine", "Lean.Own.t"], ["OnNamed.mine"]],
  ["OnBeside", ["OnBeside"], ["OnBeside.t"], ["Beside.open_"]],
  ["Parts", ["PartsNot"], ["Parts.More.t", "Parts.f0", "Parts.t"], ["PartsNot.t"]],
  // Lean's own library, as if it were the proofs: thousands of theorems, of every kind that there is.
  ["Init", ["Parts"], ["Nat.add_comm"], ["Parts.t"]],
  ["Nowhere", ["Parts"], [], ["Parts.t"]],
]

const program = `#eval TslInspect.reporting fun report => do
${ROWS.map(([asked, loaded]) => `  do
    let env ← TslInspect.libraries #[${loaded.map((l) => `"${l}".toName`).join(", ")}]
    let _asked : TslVerifyIntrospect.Asked := { proofLib? := some "${asked}".toName, corpusPrefix := \`G, corpusNames := #[], refused := [] }
    let before : Array Lean.Name := Id.run do
      let mut names := #[]
      for (n, ci) in env.constants.toList do
        if TslVerifyIntrospect.inProofLib env n && !n.isInternalDetail then
          if let .thmInfo _ := ci then names := names.push n
      return names
    let now := TslVerifyIntrospect.theoremsOfProofLib env
    report (Lean.Json.mkObj [("asked", "${asked}"), ("same", Lean.toJson (now == before)), ("count", Lean.toJson before.size), ("names", Lean.toJson (if before.size < 100 then now.map (·.toString) else (now.filter fun n => n == \`\`Nat.add_comm || n.toString == "Parts.t").map (·.toString)))]).compress`).join("\n")}`

describe("the theorems of the proof library", { timeout: 300_000 }, () => {
  let dir = ""
  const said = new Map<string, { readonly same: boolean; readonly count: number; readonly names: readonly string[] }>()
  beforeAll(async () => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-theorems-")))
    const libraries = Object.keys(SOURCES).map((name) => `[[lean_lib]]\nname = "${name}"\nroots = ["${name}"]\n`)
    for (const [name, text] of [["lean-toolchain", readFileSync(join(REPO, "lean-toolchain"), "utf8")], ["lakefile.toml", `name = "theorems"\n\n${libraries.join("\n")}`], ...Object.entries(SOURCES).map(([m, t]) => [`${m.replaceAll(".", "/")}.lean`, t])] as const) {
      mkdirSync(dirname(join(dir, name!)), { recursive: true })
      writeFileSync(join(dir, name!), text!)
    }
    const lean = await withCompiledJudge(processToolchain(resolveLake()), REPO)
    const built = lean.build(dir, Object.keys(SOURCES))
    expect(built.exit, [...built.diagnostics.map((d) => d.message), ...built.lines].join("\n")).toBe(0)
    const run = lean.inspect(dir, { name: "introspection", file: "Introspect.lean", text: program, library: JUDGE })
    expect(run.report, [...run.diagnostics.map((d) => `${d.line}: ${d.message}`), ...run.lines].join("\n")).not.toBeNull()
    expect(run.loaded).toBe(true)
    for (const line of run.report!) {
      const { asked, ...rest } = JSON.parse(line) as { asked: string; same: boolean; count: number; names: string[] }
      said.set(asked, rest)
    }
  }, 300_000)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it.each(ROWS)("%s: the same in both ways", (asked, _, among, not) => {
    const { same, count, names } = said.get(asked)!
    expect(same).toBe(true)
    expect(names).toEqual(expect.arrayContaining([...among]))
    for (const name of not) expect(names).not.toContain(name)
    if (asked === "Init") expect(count).toBeGreaterThan(5000)
    if (asked === "Nowhere") expect(count).toBe(0)
  })
})
