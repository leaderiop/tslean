import { describe, expect, it } from "vitest"
import { ALL, GOOD, each, everyStepRuns, failed, levels, program } from "./support/every-step.ts"
import { removeScratch } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-635: what `verify` says of a theorem when a step failed, on the screen, in the report and in the digest, with the real Lean.
 * A failure that belongs to a name takes the word from that name and from what depends on it. Any other takes it from all. */

removeScratch()
const verify = everyStepRuns()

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

  it("the build of the proofs fails: no line of a theorem at all (a refused library: kept-library.test.ts)", () => {
    const broken = verify(program(), `${GOOD}\ntheorem wrong : (1 : Nat) = 2 := rfl\n`)
    expect(failed(broken)).toEqual(["build fail", "audit skipped", "theorems skipped"])
    expect(broken.report.theorems).toEqual([])
    expect(broken.text).not.toMatch(/P\.\w+: PROVEN/)
  })
})
