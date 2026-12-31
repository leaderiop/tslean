import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { LEAN_IDENT_TOKENS } from "@ts-lean/translate"
import { validateReport } from "../src/commands/verify.ts"
import { removeScratch, runInStore, tempDir, testStore, tsProject } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"

/* T-P6-635: what `verify` says of a theorem when a step failed, on the screen, in the report and in the digest, with the real Lean.
 * A failure that belongs to a name takes the word from that name and from what depends on it. Any other takes it from all. */

removeScratch()

/** `annotation` stands above `double`. The others reach it by a call, by another name for it, by a function that is
 * given it; `other` does not. */
const program = (annotation = ""): string => `${annotation}export function double(n: number): number {
  return n * 2
}
export function quad(n: number): number {
  return double(double(n))
}
const twice = double
export function renamed(n: number): number {
  return twice(n)
}
export function given(xs: readonly number[]): number[] {
  return xs.map(double)
}
export function other(n: number): number {
  return n + 1
}
`
const HEAD = "import TsLeanProject.Index\n\nnamespace P\nopen TsLean TsLeanProject.Index\n"
const GOOD = `
theorem double_two : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl
theorem quad_two : quad (ε := Empty) (JsNum.int 2) = pure (JsNum.int 8) := by rfl
theorem renamed_two : renamed (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by rfl
theorem given_two : given (ε := Empty) [JsNum.int 2] = pure [JsNum.int 4] := by rfl
theorem other_two : other (ε := Empty) (JsNum.int 2) = pure (JsNum.int 3) := by rfl
theorem plain : (1 : Nat) + 1 = 2 := rfl
/-- Says nothing of \`double\`: only the proof uses it. -/
theorem by_the_way : (1 : Nat) + 1 = 2 := (fun _ => rfl : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) → (1 : Nat) + 1 = 2) double_two
theorem by_a_lemma : (2 : Nat) = 2 ∧ True := ⟨by_the_way ▸ rfl, trivial⟩
`
const ALL = ["double_two", "quad_two", "renamed_two", "given_two", "other_two", "plain", "by_the_way", "by_a_lemma"]

interface Said {
  readonly code: number
  readonly text: string
  readonly report: Report
  /** The level and the reason of each theorem of P. */
  readonly level: Readonly<Record<string, readonly [string, string | undefined]>>
}

/** Most rows are about one program: its library is built once and kept here. The proofs are built, and both libraries are audited, in each row. */
let kept: string | undefined
const store = (): string => (kept ??= testStore("tsl-every-step-store-"))

/** Runs the command, and holds the three places against each other: the screen, the report and the digest. */
function verify(source: string, proofs: string): Said {
  const project = tsProject({ "index.ts": source })
  const at = join(project, "proofs")
  mkdirSync(at)
  writeFileSync(join(at, "P.lean"), `${HEAD}${proofs}\nend P\n`)
  const out = tempDir("tsl-every-step-")
  const run = runInStore(store(), ["--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "r.json"), "--digest", join(out, "d.json"), "--proofs", "P", "--proof-dir", at])
  const text = run.stdout + run.stderr
  const report = jsonFrom<Report>(run, join(out, "r.json"))
  const digest = jsonFrom<{ readonly theorems: Record<string, string>; readonly reasons?: Record<string, string> }>(run, join(out, "d.json"))
  expect(validateReport(report), text).toEqual([])
  const theorems = report.theorems as readonly (Report["theorems"][number] & { readonly reason?: string })[]
  const level: Record<string, readonly [string, string | undefined]> = {}
  for (const t of theorems) {
    level[t.name.slice(2)] = [t.status, t.reason]
    expect(text).toContain(`    ${t.name}: ${t.status}${t.reason === undefined ? "" : ` (${t.reason})`} · rests on`)
    expect([digest.theorems[t.name], digest.reasons?.[t.name]]).toEqual([t.status, t.reason])
  }
  // Every other line that counts them says the same number.
  const proven = theorems.filter((t) => t.status === "PROVEN").length
  if (theorems.length > 0) expect(text).toContain(`${theorems.length} theorems in P, ${proven} PROVEN`)
  expect(text).toContain(`${theorems.length} theorems: ${proven} PROVEN`)
  expect([run.code, report.verdict]).toEqual(report.steps.every((s) => s.status === "pass") ? [0, "pass"] : [1, "fail"])
  return { code: run.code, text, report, level }
}
const failed = (said: Said): string[] => said.report.steps.filter((s) => s.status !== "pass").map((s) => `${s.step} ${s.status}`)
const levels = (said: Said): Record<string, string> => Object.fromEntries(Object.entries(said.level).map(([name, [status]]) => [name, status]))
const each = (names: readonly string[], level: string): Record<string, string> => Object.fromEntries(names.map((name) => [name, level]))

describe("a theorem beside a step that failed (T-P6-635)", { timeout: 900_000 }, () => {
  it("nothing failed: PROVEN without a word beside it", () => {
    const said = verify(program(), GOOD)
    expect(failed(said)).toEqual([])
    expect(said.level).toEqual(Object.fromEntries(ALL.map((name) => [name, ["PROVEN", undefined]])))
  })

  it("a proof with `sorry` and an axiom of the library: these and what depends on them; the others stay PROVEN and say that the run failed", () => {
    const said = verify(program(), `${GOOD}
theorem open_ : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 5) := by
  sorry
theorem from_open : double (ε := Empty) (JsNum.int 2) = pure (JsNum.int 5) ∧ True := ⟨open_, trivial⟩
axiom told : (1 : Nat) = 2
theorem from_told : (1 : Nat) = 2 := told
def held : Nat := (sorry : Nat)
theorem about_held : held = held := rfl
`)
    expect(failed(said)).toEqual(["audit fail", "theorems fail"])
    expect(levels(said)).toEqual({ ...each(ALL, "PROVEN"), ...each(["open_", "from_open", "from_told", "about_held"], "UNPROVEN") })
    expect(["open_", "from_open", "from_told", "about_held"].map((name) => said.level[name]![1])).toEqual(["depends on sorryAx", "depends on sorryAx", "depends on P.told", "depends on sorryAx"])
    expect(new Set(ALL.map((name) => said.level[name]![1]))).toEqual(new Set(["the run as a whole failed: the step audit failed for P.about_held, P.from_open, P.from_told and 3 more; the step theorems failed for P.about_held, P.from_open, P.from_told and 1 more"]))
  })

  it.each<readonly [string, string]>([
    ["a word that is no axiom of a theorem", "#eval (1 : Nat)"],
    ["compiled code in the place of a definition", "def yes (_ : Nat) : Bool := true\n@[implemented_by yes] def no (_ : Nat) : Bool := false"],
    ["`sorry` in a macro: no declaration has it", "macro \"later\" : tactic => `(tactic| sorry)"],
  ])("a finding that belongs to no theorem, %s, beside a `sorry` that does: no theorem keeps the word", (_, line) => {
    const said = verify(program(), `${line}\n${GOOD}\ntheorem open_ : (1 : Nat) = 2 := by sorry\n`)
    expect(failed(said)).toEqual(["audit fail", "theorems fail"])
    expect(levels(said)).toEqual(each([...ALL, "open_"], "UNPROVEN"))
    expect(said.level["open_"]![1]).toBe("depends on sorryAx")
    expect(said.level["plain"]![1]).toBe("nothing is established: the step audit failed")
  })

  const REACHING = ["double_two", "quad_two", "renamed_two", "given_two", "by_the_way", "by_a_lemma"]
  it("an annotation that is not read: its function, whatever reaches it by a call, by another name or only in a proof; the others stay PROVEN", () => {
    const said = verify(program("//@ ensures __result >\n"), GOOD)
    expect(failed(said)).toEqual(["extract fail"])
    expect(levels(said)).toEqual({ ...each(REACHING, "UNPROVEN"), ...each(["other_two", "plain"], "PROVEN") })
    expect(said.level["quad_two"]![1]).toBe("nothing is established: the step extract failed for v:index.ts#double, which this reaches")
    expect(said.level["plain"]![1]).toBe("the run as a whole failed: the step extract failed for v:index.ts#double")
  })

  it("the same beside a proof with `sorry`, which the separate runs of Lean find: both are said", () => {
    const said = verify(program("//@ ensures nobody(n)\n"), `${GOOD}\ntheorem open_ : other (ε := Empty) (JsNum.int 2) = pure (JsNum.int 4) := by sorry\n`)
    expect(failed(said)).toEqual(["extract fail", "audit fail", "theorems fail"])
    expect(levels(said)).toEqual({ ...each([...REACHING, "open_"], "UNPROVEN"), ...each(["other_two", "plain"], "PROVEN") })
    expect(said.level["plain"]![1]).toBe("the run as a whole failed: the step extract failed for v:index.ts#double; the step audit failed for P.open_; the step theorems failed for P.open_")
  })

  it("of functions that call each other, each one reaches the other, though Lean's `down` does not name `up`", () => {
    const source = (annotation: string): string => `${annotation}export function up(n: number): number {
  return n >= 3 ? n : down(n + 1)
}
export function down(n: number): number {
  return up(n + 1)
}
export function other(n: number): number {
  return n + 1
}
`
    const proofs = "theorem down_ : down (ε := Empty) = down := rfl\ntheorem part : @down.mutual = @down.mutual := rfl\ntheorem other_ : other (ε := Empty) = other := rfl"
    const said = verify(source("//@ ensures __result >\n"), proofs)
    expect(failed(said)).toEqual(["extract fail"])
    expect(levels(said)).toEqual({ down_: "UNPROVEN", part: "UNPROVEN", other_: "PROVEN" })
    expect(said.level["down_"]![1]).toBe("nothing is established: the step extract failed for v:index.ts#up, which this reaches")
  })

  it("a function whose name is a word of Lean, or no plain name there: its annotation, its theorem and those of its callers belong to it", () => {
    const source = (annotation: string): string => `${annotation}export function end(n: number): number {
  return n * 2
}
export function where$(n: number): number {
  return end(n)
}
export function other(n: number): number {
  return n + 1
}
`
    const proofs = "theorem end_ : «end» (ε := Empty) = «end» := rfl\ntheorem where_ : «where$» (ε := Empty) = «where$» := rfl\ntheorem other_ : other (ε := Empty) = other := rfl"
    const said = verify(source("//@ ensures __result >\n"), proofs)
    expect(failed(said)).toEqual(["extract fail"])
    expect(levels(said)).toEqual({ end_: "UNPROVEN", where_: "UNPROVEN", other_: "PROVEN" })
    expect(new Set(["end_", "where_"].map((name) => said.level[name]![1]))).toEqual(new Set(["nothing is established: the step extract failed for v:index.ts#end, which this reaches"]))
    // What each is about, with all that hangs on it, and the places where the model may stop.
    const about = said.report.theorems.map((t) => [t.name, t.about, t.boundaries.includes("not-compared"), t.boundaries.includes("model-fault")])
    expect(about).toEqual([["P.end_", ["v:index.ts#end"], true, true], ["P.other_", ["v:index.ts#other"], true, true], ["P.where_", ["v:index.ts#where$"], true, true]])
    const rows = said.report.declarations as unknown as readonly { readonly id: string; readonly deps: readonly string[]; readonly stops: readonly { readonly operation: string; readonly line: number | null; readonly through: string | null }[] }[]
    const caller = rows.find((d) => d.id === "v:index.ts#where$")!
    expect([caller.deps, caller.stops.map((s) => [s.operation, s.line, s.through])]).toEqual([["v:index.ts#end"], [["end", 6, "v:index.ts#end"]]])
  })

  it("every word that the translator quotes, as a function and as a member of a class: the theorem is about it, and nothing of it is unknown", () => {
    const names = [...LEAN_IDENT_TOKENS].filter((word) => {
      try {
        return /^[\w$]+$/.test(word) && new Function(`"use strict"; const ${word} = 1; return ${word}`)() === 1
      } catch {
        return false
      }
    })
    expect(names.length).toBeGreaterThan(150)
    const source = `${names.map((word) => `export function ${word}(n: number): number { return n }`).join("\n")}
export class Zone { readonly n: number; constructor(n: number) { this.n = n } static end(): number { return 1 } static from(n: number): number { return n } }
export function useZone(n: number): number { return Zone.end() + Zone.from(n) }
`
    const all = [...names, "Zone.end", "Zone.from", "useZone"]
    const said = verify(source, all.map((name, i) => `theorem t${i} : @TsLeanProject.Index.«${name}» = @TsLeanProject.Index.«${name}» := rfl`).join("\n"))
    expect(failed(said)).toEqual([])
    const about = new Map(said.report.theorems.map((t) => [t.name, t]))
    expect(all.map((_, i) => [about.get(`P.t${i}`)!.status, about.get(`P.t${i}`)!.about])).toEqual(all.map((name) => ["PROVEN", [`v:index.ts#${name}`]]))
    const rows = said.report.declarations as unknown as readonly { readonly id: string; readonly deps: readonly string[] }[]
    expect(rows.find((d) => d.id === "v:index.ts#useZone")!.deps).toEqual(["v:index.ts#Zone.end", "v:index.ts#Zone.from"])
  })

  it("an annotation that is attached to no function: nobody can say whom it is about, so no theorem keeps the word", () => {
    const said = verify(`${program()}//@ ensures true\nexport const seven = 7\n`, GOOD)
    expect(failed(said)).toEqual(["extract fail"])
    expect(said.level).toEqual(Object.fromEntries(ALL.map((name) => [name, ["UNPROVEN", "nothing is established: the step extract failed"]])))
  })

  it("the build of the proofs fails: no line of a theorem at all (a refused library: kept-library.test.ts)", () => {
    const broken = verify(program(), `${GOOD}\ntheorem wrong : (1 : Nat) = 2 := rfl\n`)
    expect(failed(broken)).toEqual(["build fail", "audit skipped", "theorems skipped"])
    expect(broken.report.theorems).toEqual([])
    expect(broken.text).not.toMatch(/P\.\w+: PROVEN/)
  })
})
