import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { BOUNDARY_WORDS } from "../src/theorem-words.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"

/* T-P6-680: two different numbers are two values in a theorem, wherever they stand; and a theorem that compares values that can hold a
 * zero says so, for the model has one zero. One run of `verify --project` answers all the rows. */

removeScratch()

/** Each place holds the first number in `<place>1` and the second in `<place>2`. */
const PLACES = {
  alone: ["number", (n: string) => n],
  field: ["Box", (n: string) => `({ n: ${n} })`],
  list: ["readonly number[]", (n: string) => `[1, ${n}]`],
  a_map: ["ReadonlyMap<string, number>", (n: string) => `new Map([["a", ${n}]])`],
  an_unknown: ["unknown", (n: string) => n],
} as const
const NUMBERS = { tenths: ["0.1", "0.2"], signs: ["0.5", "-0.5"], ends: ["Infinity", "-Infinity"], no_number: ["NaN", "0.5"], whole: ["1", "0.5"] } as const
const pairs = Object.entries(PLACES).flatMap(([place, [type, of]]) => Object.entries(NUMBERS).map(([kind, [a, b]]) => ({ name: `${place}_${kind}`, type, a: of(a), b: of(b) })))

const TS = `export interface Box { readonly n: number }
export const same = (x: number): number => (Number.isFinite(x) ? (Number.isInteger(x) ? x : 0.5) : x)
export const zero = (): number => 0
export const minus = (): number => -0
export const MINUS = -0
export const three = (): number => 3
export const below = (): number => -3
export const thrown1 = (): number => { throw 0.1 }
export const thrown2 = (): number => { throw 0.2 }
export const text1 = (n: number): string => \`\${n / 10}\`
export const size = (s: string): number => s.length
export const yes = (n: number): boolean => n === 0
export const thrower = (n: number): number => { if (n > 1) throw new Error("no"); return n }
${pairs.map((p) => `export const ${p.name}1 = (): ${p.type} => ${p.a}\nexport const ${p.name}2 = (): ${p.type} => ${p.b}`).join("\n")}
`

/** The theorem; and does its statement compare values that can hold a zero? */
const ROWS: Readonly<Record<string, readonly [lean: string, zeros: boolean]>> = {
  zero_is_minus: ["A.zero (ε := Empty) = A.minus := rfl", true],
  not_equal: ["A.zero (ε := Empty) ≠ A.three := by intro h; cases h", false],
  not_equal_open: ["(x : JsNum) : x ≠ x → False := fun h => h rfl", true],
  a_zero_shown: ["A.zero (ε := Empty) = pure (.int 0) := rfl", true],
  three_shown: ["A.three (ε := Empty) = pure (.int 3) := rfl", false],
  shown_first: ["pure (.int 3) = A.three (ε := Empty) := rfl", false],
  shown_first_beside_an_open_call: ["(x : JsNum) (_ : pure (.int 3) = A.same (ε := Empty) x) : True := trivial", false],
  shown_by_run: ["TsLean.run (A.three (ε := Empty)) = some (.ok (.int 3)) := rfl", false],
  a_negative_shown: ["A.below (ε := Empty) = pure (.int (-3)) := rfl", false],
  zero_on_one_side: ["A.minus (ε := Empty) = pure (.int 0) := rfl", true],
  by_bne: ["(x : JsNum) : (x != x) = false := by simp", true],
  by_heq: ["(x : JsNum) : HEq x x := HEq.rfl", true],
  in_a_let: ["let p : Prop := A.zero (ε := Empty) = A.minus; p := rfl", true],
  behind_exists: ["∃ x : JsNum, x = x := ⟨.nan, rfl⟩", true],
  a_variable: ["(x : JsNum) : x = x := rfl", true],
  behind_a_definition: ["Alike := rfl", true],
  behind_two: ["Alike2 := rfl", true],
  as_a_premise: ["(x y : JsNum) (h : x = y) : True := trivial", true],
  under_not: ["¬ (A.zero (ε := Empty) = A.three) := by intro h; cases h", false],
  by_beq: ["(JsNum.int 0 == JsNum.int 0) = true := rfl", true],
  decided: ["decide (JsNum.int 0 = JsNum.int 0) = true := rfl", true],
  a_condition: ["(x y : JsNum) : (if x = y then 1 else 1) = 1 := by split <;> rfl", true],
  in_a_list: ["([.int 0] : List JsNum) = [.int 0] := rfl", true],
  a_list_shown: ["([.int 1, .nan] : List JsNum) = [.int 1, .nan] := rfl", false],
  a_member: ["JsNum.int 1 ∈ [JsNum.int 1] := List.mem_singleton.mpr rfl", true],
  a_box: ["(b : Record_Box) : b = b := rfl", true],
  an_unknown_value: ["(v : Unknown) : v = v := rfl", true],
  no_number_in_it: ["(s : JsString) : s = s := rfl", false],
  of_nat: ["(n : Nat) : n = n := rfl", false],
  js_equal: ["(x : JsNum) : A.yes (ε := Empty) x = pure true ∨ True := .inr trivial", false],
  // An equality that a function of Lean gets as an instance, or that something else gives its values to.
  by_contains: ["(([.int 0] : List JsNum).contains (.int 0)) = true := rfl", true],
  by_elem: ["(List.elem (JsNum.int 0) [.int 0]) = true := rfl", true],
  by_count: ["(([.int 0] : List JsNum).count (.int 0)) = 1 := rfl", true],
  by_index_of: ["(([.int 0] : List JsNum).idxOf (.int 0)) = 0 := rfl", true],
  by_lookup: ["(([(JsNum.int 0, 7)] : List (JsNum × Nat)).lookup (.int 0)) = some 7 := rfl", true],
  by_doubles: ["(([.int 0, .int 0] : List JsNum).eraseDups).length = 1 := by decide", true],
  handed_on: ["(([.int 0] : List JsNum).all (BEq.beq (JsNum.int 0))) = true := rfl", true],
  handed_on_bare: ["List.Pairwise (Eq : JsNum → JsNum → Prop) [] := .nil", true],
  own_class: ["Same.same HidProofs.A.zero' HidProofs.A.minus' := rfl", true],
  a_field_of_an_instance: ["instSameJsNum.1 HidProofs.A.zero' HidProofs.A.minus' := rfl", true],
  own_equality: ["(Wrapped.mk (.int 3) == Wrapped.mk (.int 3)) = true := rfl", true],
  own_equality_in_a_list: ["([Wrapped.mk (.int 3)] == [Wrapped.mk (.int 3)]) = true := rfl", true],
  own_inductive: ["OnlyZero (.int 0) := .mk", true],
  a_subtype: ["∃ v : { x : JsNum // x = .int 0 }, v.1 = v.1 := ⟨⟨.int 0, rfl⟩, rfl⟩", true],
  // For every predicate: an equality in other words.
  any_predicate: ["(P : JsResult Empty JsNum → Prop) (h : P A.zero) : P A.minus := h", true],
  any_function: ["(f : JsResult Empty JsNum → Nat) : f A.zero = f A.minus := rfl", true],
  // A definition that takes the whole number out of the number.
  the_number_in_it: ["(match TsLean.run (A.minus (ε := Empty)) with | some (.ok (.int i)) => i = 0 | _ => False) := rfl", true],
  a_literal_in_it: ["(match TsLean.run (A.minus (ε := Empty)) with | some (.ok (.int 0)) => True | _ => False) := trivial", true],
  as_an_integer: ["AsInt (TsLean.run (A.minus (ε := Empty))) = 0 := rfl", true],
  as_a_test: ["IsZ (TsLean.run (A.minus (ε := Empty))) = true := rfl", true],
  // These have the condition without a need: the walk does not run the program, and does not read what is done with the whole number.
  as_an_integer_three: ["AsInt (TsLean.run (A.three (ε := Empty))) = 3 := rfl", true],
  as_a_sign: ["Positive (TsLean.run (A.minus (ε := Empty))) = false := rfl", true],
  not_on_the_list: ["(([.int 0] : List JsNum).dropLast).length = 0 := rfl", true],
  // What does not tell a zero from another number, or only carries it.
  its_kind: ["IsWhole (.int 0) = true := rfl", false],
  an_element: ["(xs : List JsNum) : xs[0]?.isSome = !xs.isEmpty := by cases xs <;> rfl", false],
  joined: ["(([.int 0] : List JsNum) ++ ([.int 0] : List JsNum)).length = 2 := rfl", false],
  safe: ["JsNum.isSafeInt (.int 0) := by simp [JsNum.isSafeInt, JsNum.safeInt, JsNum.MAX_SAFE]", false],
  by_its_kind: ["IsThree (TsLean.run (A.three (ε := Empty))) = true := rfl", false],
  rewrapped: ["TsLean.run (ExceptT.mk (ExceptT.run (A.three (ε := Empty)))) = some (.ok (.int 3)) := rfl", false],
  a_type_of_types: ["∀ _ : PLift (StateT JsNum = StateT JsNum), True := fun _ => trivial", false],
  a_function_that_throws: ["TsLean.run (A.thrower (.int 1)) = some (.ok (.int 1)) := rfl", false],
  a_function_that_throws_a_zero: ["TsLean.run (A.thrower (.int 0)) = some (.ok (.int 0)) := rfl", true],
  // An equality that a type of the proof file holds: no argument of it is a number.
  in_a_structure: ["Claim := ⟨rfl⟩", true],
  in_an_inductive: ["Claim2 3 := .mk rfl", true],
  in_a_class: ["Claim3 := ⟨rfl⟩", true],
  one_step_deeper: ["Nonempty Deep := ⟨⟨⟨rfl⟩⟩⟩", true],
  in_a_mutual_pair: ["Even 0 := .zero rfl", true],
  opaque_to_lean: ["Hidden → Hidden := id", true],
  a_type_without: ["Plain 3 := .step 2 .zero", false],
  // The codec has two zeros, and the value in Node is -0.
  encoded: ["TsLean.Oracle.encNum MINUS = TsLean.TslValue.int 0 := rfl", true],
  encoded_not: ["TsLean.Oracle.encNum MINUS ≠ TsLean.TslValue.negZero := by intro h; cases h", true],
  as_json: ["(TsLean.TslValue.toJson (.int 0)).compress = (TsLean.TslValue.toJson (.int 0)).compress := rfl", true],
  a_match_on_the_tag: ["True ∧ (match TsLean.Oracle.encNum MINUS with | .negZero => False | _ => True) := ⟨trivial, trivial⟩", true],
  the_kind_of_a_tag: ["True ∧ (match TsLean.Oracle.encNum MINUS with | .str _ => False | _ => True) := ⟨trivial, trivial⟩", true],
  the_recursor_of_the_tag: ["(v : TslValue) : ByRec v ∨ True := .inr trivial", true],
  a_tagged_text: ["(TsLean.TslValue.nan) = TsLean.TslValue.nan := rfl", false],
  a_premise_of_order: ["(n : Nat) (_ : n < 3) : A.three (ε := Empty) = pure (.int 3) := rfl", false],
}

let report: Report
let printed = ""
beforeAll(async () => {
  const dir = tempDir("tsl-numbers-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const differ = pairs.map((p) => `theorem differ_${p.name} : A.${p.name}1 (ε := Empty) ≠ A.${p.name}2 := by intro h; cases h\n`)
  const rows = Object.entries(ROWS).map(([name, [lean]]) => `theorem ${name} ${lean.startsWith("(") && /^\([^()]*\) *[:(]/u.test(lean) ? "" : ": "}${lean}\n`)
  writeFileSync(join(proofDir, "HidProofs.lean"), `import TsLeanProject
open TsLean TsLeanProject TsLeanProject.A
namespace HidProofs
theorem differ_thrown : A.thrown1 ≠ A.thrown2 := by intro h; cases h
def Differ : Prop := A.alone_tenths1 (ε := Empty) ≠ A.alone_tenths2
theorem behind : Differ := by intro h; cases h
theorem differ_behind_a_definition_and_a_lemma : Differ := behind
theorem differ_as_a_premise (h : A.alone_tenths1 (ε := Empty) = A.alone_tenths2) : False := behind h
theorem text_stops : A.text1 (ε := Empty) (.int 1) = A.text1 (.int 2) := rfl
def Alike : Prop := A.zero (ε := Empty) = A.minus
def Alike2 : Prop := Alike
def AsInt : Option (Except (JsFault Empty) JsNum) → Int
  | some (.ok (.int i)) => i
  | _ => 99
def IsZ : Option (Except (JsFault Empty) JsNum) → Bool
  | some (.ok (.int 0)) => true
  | _ => false
def Positive : Option (Except (JsFault Empty) JsNum) → Bool
  | some (.ok (.int i)) => decide (0 < i)
  | _ => false
def IsWhole : JsNum → Bool
  | .int _ => true
  | _ => false
def IsThree : Option (Except (JsFault Empty) JsNum) → Bool
  | some (.ok _) => true
  | _ => false
noncomputable def ByRec (v : TslValue) : Prop := by
  refine TslValue.rec (motive_1 := fun _ => Prop) (motive_2 := fun _ => Prop) (motive_3 := fun _ => Prop) (motive_4 := fun _ => Prop) (motive_5 := fun _ => Prop) (motive_6 := fun _ => Prop) (motive_7 := fun _ => Prop) (motive_8 := fun _ => Prop) ?_ ?zero ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ ?_ v
  case zero => exact False
  all_goals intros; exact True
class Same (α : Type) where
  same : α → α → Prop
instance instSameJsNum : Same JsNum := ⟨Eq⟩
def A.zero' : JsNum := .int 0
def A.minus' : JsNum := .int 0
inductive OnlyZero : JsNum → Prop
  | mk : OnlyZero (.int 0)
structure Claim : Prop where
  h : A.zero (ε := Empty) = A.minus
inductive Claim2 (n : Nat) : Prop
  | mk : n = 3 → Claim2 n
  | other (_ : A.zero (ε := Empty) = A.minus) : Claim2 n
class Claim3 : Prop where
  h : A.zero (ε := Empty) = A.minus
structure Deep where
  c : Claim
mutual
inductive Even : Nat → Prop
  | zero : A.zero (ε := Empty) = A.minus → Even 0
  | next (n : Nat) : Odd n → Even (n + 1)
inductive Odd : Nat → Prop
  | next (n : Nat) : Even n → Odd (n + 1)
end
opaque Hidden : Prop
inductive Plain : Nat → Prop
  | zero : Plain 0
  | one : Plain 1
  | step (n : Nat) : Plain 0 → Plain (n + 1)
structure Wrapped where
  num : JsNum
instance : BEq Wrapped := ⟨fun a b => AsInt (some (.ok a.num)) == AsInt (some (.ok b.num))⟩
theorem same_is_not_identity : ¬ ∀ x : JsNum, A.same (ε := Empty) x = pure x := fun h => nomatch h (.frac ⟨false, 0, 1⟩)
${differ.join("")}${rows.join("")}end HidProofs
`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(tsProject({ "a.ts": TS }), "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = JSON.parse(readFileSync(out, "utf8")) as Report
}, 600000)

const theorem = (name: string) => report.theorems.find((t) => t.name === `HidProofs.${name}`)

describe("two different numbers", () => {
  it.each(["same_is_not_identity", "differ_thrown", "differ_behind_a_definition_and_a_lemma", "differ_as_a_premise", ...pairs.map((p) => `differ_${p.name}`)])("%s: that they differ is PROVEN", (name) => {
    expect(theorem(name)?.status, printed.slice(0, 3000)).toBe("PROVEN")
  })
  it.each(Object.entries(ROWS))("%s: has the condition of the zeros only where it applies", (name, [, zeros]) => {
    expect(theorem(name)?.status, printed.slice(0, 3000)).toBe("PROVEN")
    expect(theorem(name)!.boundaries.includes("zeros")).toBe(zeros)
  })
  it("the text of a fraction: the model stops on both sides, so the claim says that it may be false in Node", () => {
    expect(theorem("text_stops")?.status, printed.slice(0, 3000)).toBe("PROVEN")
    expect(theorem("text_stops")!.boundaries).toContain("stop-unseen")
  })
  it("the register and the screen name it", () => {
    expect(report.assumptions.filter((a) => a.id === "b:zeros")).toHaveLength(1)
    const names = report.theorems.filter((t) => t.boundaries.includes("zeros")).map((t) => t.name)
    expect(printed).toContain(`verify: ${names.length} of ${report.theorems.length} theorems, boundary zeros: ${BOUNDARY_WORDS.zeros}: ${names.join(", ")}`)
  })
})
