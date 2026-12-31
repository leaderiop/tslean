import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { opaqueJudgement } from "../../../tests/support/opaque-call.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-454: what a theorem assumes of an external, wherever its statement holds it. Every theorem below is true in Lean
 * and PROVEN; the rows are about what the report says each of them rests on. One `verify --project` run answers all. */

removeScratch()

const TS = `export function safe(n: number): boolean {
  return ${opaqueJudgement("n")}
}
export function viaSafe(n: number): boolean {
  return safe(n)
}
export function next(n: number): number {
  return n + 1
}
`
const SAFE = "TsLeanProject.External.ext_es_Number_prototype_toLocaleString_c421318a"
const BEQ = "TsLean.instBEqUnknown.beq"
const VOID = "TsLean.JsVoid.of"
const RESOLVE = "_private.TsLean.Value.0.TsLean.TslValue.resolveIn"

const PRELUDE = `import TsLeanProject
open TsLean TsLeanProject
namespace HidProofs
abbrev safe (n : JsNum) : JsResult Unit Bool := A.safe n
abbrev via (n : JsNum) : JsResult Unit Bool := A.viaSafe n
def one : JsNum := .int 1
def Total : Prop := ∀ n, safe n = pure true
private def PrivateTotal : Prop := Total
theorem use (h : Total) (n : JsNum) : via n = pure true := by simp [via, A.viaSafe]; exact h n
structure World where
  size : Nat
  total : Total
structure Outer where
  world : World
class Known : Prop where
  total : Total
inductive Holds : Prop where
  | intro : (Total → via one = pure true) → Holds
structure Both : Prop where
  fst : 1 = 1
  snd : Total → via one = pure true
def Claim : Prop := Total → ∀ n, via n = pure true
def ClaimOfClaim : Prop := 1 = 1 ∧ Claim
def Reads (n : JsNum) : Prop := via n = via n
noncomputable def chosen : Nat := open Classical in if Total then 1 else 2
opaque secret : Nat
noncomputable def ByIf : Prop := open Classical in if 1 = 1 then (Total → via one = pure true) else True
def ByMatch : Nat → Prop
  | 0 => 1 = 1
  | _ => True
structure Ordered where
  answer : JsResult Unit Bool
instance : LE Ordered := ⟨fun a b => a.answer = pure true → a.answer = pure true⟩
inductive IfTrue (r : JsResult Unit Bool) : Prop where
  | intro : (r = pure true → r = pure true) → IfTrue r
structure Box (p : Prop) : Prop where
  open_ : p → p
def AllOf : List JsNum → Prop
  | [] => Total → via one = pure true
  | _ :: xs => AllOf xs
def pick (n : JsNum) : Prop := match n with
  | .int _ => Total → via one = pure true
  | _ => True
instance : Coe JsNum Prop := ⟨fun n => Total → via n = pure true⟩
class Law (α : Type) where
  law : α → Prop
instance : Law Nat := ⟨fun _ => Total → via one = pure true⟩
`

/** `Twice14` unfolds to 2^14 claims that only mention the external: more than the walk unfolds. */
/** A type that Lean unfolds one level at a time: 3000 levels are more than its limit on recursion, so the walk of a value of it fails. */
const DEEP = `def Deep (α : Type) : Nat → Type
  | 0 => α
  | n + 1 => Deep α n
def deep {α : Type} (a : α) : (n : Nat) → Deep α n
  | 0 => a
  | n + 1 => deep a n
theorem deep_mention : deep (safe one) 3 = deep (safe one) 3 := rfl
${["safe one", "secret"].map((e, i) => `set_option maxRecDepth 100000 in\ntheorem too_deep${i} : deep (${e}) 3000 = deep (${e}) 3000 := rfl\n`).join("")}`
/** Pairs of propositions that Lean prints alike, and one proposition that stands in two theorems. */
const NOTS = "¬ ".repeat(60)
const ALIKE = `def Near (n : JsNum) : Prop := safe n = pure true
theorem deep_a (h : ${NOTS}(safe one = pure true)) : True := trivial
theorem deep_b (h : ${NOTS}(safe one = pure false)) : True := trivial
theorem deep_c (h : ${NOTS}(secret = 1)) : True := trivial
theorem implicit_a (h : A.safe (ε := Nat) one = pure true) : True := trivial
theorem implicit_b (h : A.safe (ε := Unit) one = pure true) : True := trivial
theorem definition_a (h : Near one) : True := trivial
theorem definition_b (h : Near (.int 2)) : True := trivial
theorem variable_a (a : Nat) (n : JsNum) (h : a = a → safe n = pure true) : True := trivial
theorem variable_b (n : JsNum) (a : Int) (h : a = a → safe n = pure true) : True := trivial
theorem type_a (f : (n : Nat) → Fin (n + 1)) (h : f 0 = f 0 → safe one = pure true) : True := trivial
theorem type_b (f : Nat → Fin (0 + 1)) (h : f 0 = f 0 → safe one = pure true) : True := trivial
theorem two_in_one (h : A.safe (ε := Nat) one = pure true) (k : A.safe (ε := Unit) one = pure true) : True := trivial
theorem inside_one : (A.safe (ε := Nat) one = pure true → 1 = 1) ∧ (A.safe (ε := Bool) one = pure true → 1 = 1) := ⟨fun _ => rfl, fun _ => rfl⟩
theorem same_a (n : JsNum) (a : Nat) (h : a = a → safe n = pure true) : True := trivial
theorem same_b (a : Nat) (h : a = a → safe one = pure true) (n : JsNum) (k : a = a → safe n = pure true) : True := trivial
`
const TWICE = `def Twice0 : Prop := Reads one
theorem twice0 : Twice0 := rfl
${Array.from({ length: 14 }, (_, k) => `def Twice${k + 1} : Prop := Twice${k} ∧ Twice${k}\ntheorem twice${k + 1} : Twice${k + 1} := ⟨twice${k}, twice${k}⟩\n`).join("")}`

type Row = {
  /** The theorem, without its name. */
  readonly lean: string
  /** The opaque constants of each assumption the report must list, in the order of the statement. */
  readonly assumes: readonly (readonly string[])[]
  /** The binders of the plain premises. */
  readonly premises?: readonly string[]
  /** Every opaque constant the statement reaches, where it is more than what is assumed. */
  readonly reaches?: readonly string[]
  /** What the register says could not be followed. */
  readonly inside?: string
  /** What it uses and its printed text does not show (T-P6-469). */
  readonly hides?: readonly string[]
}

const ROWS: Readonly<Record<string, Row>> = {
  // Reported before too.
  plain: { lean: "(h : Total) (n : JsNum) : via n = pure true := use h n", assumes: [[SAFE]] },
  private_definition: { lean: "(h : PrivateTotal) (n : JsNum) : via n = pure true := use h n", assumes: [[SAFE]] },
  instance_binder: { lean: "[k : Known] (n : JsNum) : via n = pure true := use k.total n", assumes: [[SAFE]] },
  false_in_itself: { lean: "(h : safe one = pure false) (n : JsNum) : via one = via one := rfl", assumes: [[SAFE]] },
  own_opaque: { lean: "(h : secret = 3) : secret = 3 := h", assumes: [["HidProofs.secret"]] },
  no_external: { lean: "(n : JsNum) (h : n = one) : A.next (ε := Unit) n = A.next one := by rw [h]", assumes: [], premises: ["h"] },
  // The five forms that were left out, or were called premises.
  definition: { lean: ": Claim := use", assumes: [[SAFE]] },
  definition_of_a_definition: { lean: ": ClaimOfClaim := ⟨rfl, use⟩", assumes: [[SAFE]] },
  subtype_input: { lean: "(x : { _n : JsNum // Total }) : via x.1 = pure true := use x.2 _", assumes: [[SAFE]] },
  structure_input: { lean: "(w : World) (n : JsNum) : via n = pure true := use w.total n", assumes: [[SAFE]] },
  structure_in_a_structure: { lean: "(w : List Outer × Outer) (n : JsNum) : via n = pure true := use w.2.world.total n", assumes: [[SAFE]] },
  conjunction_in_the_conclusion: { lean: "(n : JsNum) : n = n ∧ (Total → via n = pure true) := ⟨rfl, fun h => use h n⟩", assumes: [[SAFE]] },
  beside_an_input: { lean: "(n : JsNum) (h : Total ∧ n = n) : via n = pure true := use h.1 n", assumes: [[SAFE]] },
  about_an_input: { lean: "(n : JsNum) (h : safe n = pure true) : safe n = pure true := h", assumes: [[SAFE]] },
  library_equality: { lean: "(h : (Unknown.null == Unknown.null) = true) : (Unknown.null == Unknown.null) = true := h", assumes: [[BEQ]] },
  library_definition: { lean: "(h : JsVoid.dropped = JsVoid.dropped) : 1 = 1 := rfl", assumes: [[VOID]] },
  library_private_opaque: { lean: "(h : TslValue.decodeSlotsLoop 1 (fun _ _ => none) [] [] .null = none) : 1 = 1 := rfl", assumes: [[RESOLVE]] },
  // Other places.
  let_in_the_statement: { lean: ": let t := Total; t → via one = pure true := fun h => use h one", assumes: [[SAFE]] },
  exists_in_the_conclusion: { lean: ": ∃ n : JsNum, Total → via n = pure true := ⟨one, fun h => use h one⟩", assumes: [[SAFE]] },
  exists_in_a_hypothesis: { lean: "(h : ∃ _n : JsNum, Total) (n : JsNum) : via n = pure true := h.elim fun _ t => use t n", assumes: [[SAFE]], hides: ["the type TsLean.JsNum of _n"] },
  negation: { lean: ": ¬ (Total ∧ via one ≠ pure true) := fun h => h.2 (use h.1 one)", assumes: [[SAFE]] },
  either_way: { lean: ": Total ↔ PrivateTotal := Iff.rfl", assumes: [[SAFE]], inside: "Iff" },
  under_two_binders: { lean: "(n : JsNum) : ∀ m : JsNum, m = n → ∀ k : Nat, k = 0 → Total → via n = pure true := fun _ _ _ _ h => use h n", assumes: [[SAFE]], premises: ["a", "a"] },
  inductive_in_the_conclusion: { lean: ": Holds := .intro fun h => use h one", assumes: [[SAFE]], inside: "HidProofs.Holds" },
  structure_in_the_conclusion: { lean: ": Both := ⟨rfl, fun h => use h one⟩", assumes: [[SAFE]], inside: "HidProofs.Both" },
  subtype_in_the_result: { lean: ": ∃ f : Total → { b : Bool // via one = pure b }, f = f := ⟨fun h => ⟨true, use h one⟩, rfl⟩", assumes: [[SAFE]], hides: ["the type HidProofs.Total → { b // HidProofs.via HidProofs.one = pure b } of f"] },
  equal_propositions: { lean: ": Total = Total := rfl", assumes: [[SAFE]] },
  decided_in_a_value: { lean: ": chosen = chosen := rfl", assumes: [[SAFE]] },
  function_given_a_proof: { lean: "(n : JsNum) (f : Total → Nat) : f = f := rfl", assumes: [[SAFE]] },
  inductive_over_a_value: { lean: ": IfTrue (via one) := .intro id", assumes: [[SAFE]], inside: "HidProofs.IfTrue" },
  structure_over_a_proposition: { lean: ": Box Total := ⟨id⟩", assumes: [[SAFE]], inside: "HidProofs.Box" },
  recursive_definition: { lean: ": AllOf [] := fun h => use h one", assumes: [[SAFE]] },
  match_on_a_value: { lean: ": pick one := fun h => use h one", assumes: [[SAFE]] },
  coercion: { lean: ": (one : Prop) := fun h => use h one", assumes: [[SAFE]] },
  // Printed as `HidProofs.instLawNat.law 3`.
  method_of_an_instance: { lean: ": Law.law (3 : Nat) := fun h => use h one", assumes: [[SAFE]] },
  type_of_the_toolchain: { lean: ": Nonempty (Total → { b : Bool // via one = pure b }) := ⟨fun h => ⟨true, use h one⟩⟩", assumes: [[SAFE]] },
  predicate_as_an_input: { lean: "(p : Prop → Prop) (a : p Total) : p Total := a", assumes: [[SAFE], [SAFE]] },
  proof_as_an_argument: { lean: "(f : Total → Nat) (h : Total) : f h = f h := rfl", assumes: [[SAFE], [SAFE]] },
  left_of_and: { lean: ": (Total → via one = pure true) ∧ 1 = 1 := ⟨fun h => use h one, rfl⟩", assumes: [[SAFE]] },
  left_of_or: { lean: ": (Total → via one = pure true) ∨ 1 = 2 := .inl fun h => use h one", assumes: [[SAFE]] },
  right_of_or: { lean: ": 1 = 2 ∨ (Total → via one = pure true) := .inr fun h => use h one", assumes: [[SAFE]] },
  left_of_an_equation: { lean: ": (open Classical in if Total then 1 else 1) = 1 := by simp", assumes: [[SAFE]] },
  right_of_an_equation: { lean: ": 1 = (open Classical in if Total then 1 else 1) := by simp", assumes: [[SAFE]] },
  comparison_in_a_value: { lean: ": (open Classical in if safe one = pure true then 1 else 1) = 1 := by simp", assumes: [[SAFE]] },
  predicate_in_a_value: { lean: ": @Classical.epsilon _ ⟨safe one⟩ (Eq (safe one)) = @Classical.epsilon _ ⟨safe one⟩ (Eq (safe one)) := rfl", assumes: [[SAFE]] },
  let_in_a_value: { lean: ": 1 = (open Classical in let t := (if Total then 1 else 1); t) := by simp", assumes: [[SAFE]] },
  function_of_a_proof: { lean: ": (fun (_ : Total) => 1) = fun _ => 1 := rfl", assumes: [[SAFE]], hides: ["the type HidProofs.Total of x"] },
  structure_built_in_place: { lean: "(h : Total) : (World.mk 1 h).size = 1 := rfl", assumes: [[SAFE], [SAFE]], hides: ["{ size := 1, total := h }, of the type HidProofs.World"] },
  named_proof_as_an_argument: { lean: ": (⟨1, use⟩ : { _n : Nat // ∀ _ : Total, ∀ n, via n = pure true }).1 = 1 := rfl", assumes: [[SAFE]], hides: ["⟨1, HidProofs.use⟩, of the type { _n // HidProofs.Total → ∀ (n : TsLean.JsNum), HidProofs.via n = pure true }"] },
  // An implication in other clothes.
  not_or: { lean: "(n : JsNum) : ¬ (via n = pure true) ∨ via n = pure true := (Classical.em (via n = pure true)).symm", assumes: [[SAFE], [SAFE]] },
  or_nothing_else: { lean: "(n : JsNum) : safe n = pure false ∨ n = n := .inr rfl", assumes: [[SAFE]] },
  if_in_a_definition: { lean: ": ByIf := by unfold ByIf; split; exact fun h => use h one; trivial", assumes: [[SAFE]], inside: "HidProofs.ByIf" },
  match_on_the_external: { lean: ": ByMatch secret := by unfold ByMatch; split <;> trivial", assumes: [["HidProofs.secret"]], inside: "HidProofs.ByMatch" },
  decided_implication: { lean: ": (open Classical in decide (Total → via one = pure true)) = true := by simpa using fun h => use h one", assumes: [[SAFE]] },
  cond_as_the_claim: { lean: ": cond (secret == 0) (1 = 1) True := by cases h : (secret == 0) <;> trivial", assumes: [["HidProofs.secret"]], inside: "cond" },
  relation_over_a_list: { lean: ": List.Pairwise (fun a _ => a = a) (List.replicate secret 1) := by simp", assumes: [["HidProofs.secret"]], inside: "List.Pairwise" },
  own_order: { lean: ": (⟨via one⟩ : Ordered) ≤ ⟨pure true⟩ := id", assumes: [[SAFE]], inside: "LE.le", hides: ["the instance HidProofs.instLEOrdered of LE HidProofs.Ordered"] },
  // A name for what the external answers.
  exists_a_function: { lean: ": ∃ f, f = via ∧ ((∀ n, f n = pure true) → 1 = 1) := ⟨_, rfl, fun _ => rfl⟩", assumes: [[SAFE]] },
  exists_an_answer: { lean: "(n : JsNum) : ∃ r, via n = r ∧ (r = pure true → safe n = pure true) := ⟨_, rfl, id⟩", assumes: [[SAFE]] },
  exists_an_answer_named_later: { lean: "(n : JsNum) : ∃ r, (r = pure true → 1 = 1) ∧ via n = r := ⟨_, fun _ => rfl, rfl⟩", assumes: [[SAFE]] },
  exists_twice: { lean: ": ∃ k : Nat, (∃ j, j = secret ∧ k = j) ∧ (k = 0 → 1 = 1) := ⟨_, ⟨_, rfl, rfl⟩, fun _ => rfl⟩", assumes: [["HidProofs.secret"]] },
  exists_a_case: { lean: "(n : JsNum) : ∃ b : Bool, (b = true → safe n = pure false) ∧ (b = false → n = n) := ⟨false, nofun, fun _ => rfl⟩", assumes: [[SAFE], [SAFE]] },
  // A condition written as data is no assumption (EL-COMP-013 §3): the external is named as mentioned.
  condition_as_data: { lean: ": ((!(secret == 0)) || 1 == 1) = true := by simp", assumes: [], reaches: ["HidProofs.secret"] },
  choice_as_data: { lean: ": (bif secret == 0 then 1 else 1) = 1 := by simp", assumes: [], reaches: ["HidProofs.secret"] },
  // Only mentioned in what is proven: no assumption, and still named.
  mentioned: { lean: "(n : JsNum) : via n = via n := rfl", assumes: [], reaches: [SAFE] },
  mentioned_through_a_definition: { lean: "(n : JsNum) : Reads n ∧ (1 = 1 ∧ Reads one) := ⟨rfl, rfl, rfl⟩", assumes: [], reaches: [SAFE] },
  mentioned_under_exists: { lean: ": ∃ n : JsNum, via n = via one := ⟨one, rfl⟩", assumes: [], reaches: [SAFE] },
  mentioned_in_a_list: { lean: "(xs : List JsNum) : xs.map (fun x => via x) = xs.map via := rfl", assumes: [], reaches: [SAFE] },
  mentioned_in_an_order: { lean: ": secret ≤ secret + 1 := Nat.le_succ _", assumes: [], reaches: ["HidProofs.secret"] },
  mentioned_as_an_answer: { lean: "(n : JsNum) : ∃ r, safe n = r := ⟨_, rfl⟩", assumes: [], reaches: [SAFE] },
  library_mentioned: { lean: ": JsVoid.dropped = JsVoid.dropped := rfl", assumes: [], reaches: [VOID] },
}

type Theorem = { name: string; statement: string; status: string; axioms: string[]; about: string[]; externals: string[]; hides: { what: string }[]; assumptions: string[]; hypotheses: { binder: string; kind: string; constant: string | null; externals: string[]; type: string; register: string | null }[] }
type Declaration = { id: string; deps: string[]; opaques: string[] }
type Document = { declarations: Declaration[]; verdict: string; steps: { step: string; status: string }[]; theorems: Theorem[]; assumptions: { id: string; kind: string; statement: string }[] }

let report: Document
let printed = ""
beforeAll(async () => {
  const dir = tempDir("tsl-statement-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  writeFileSync(join(proofDir, "HidProofs.lean"), `${PRELUDE}${TWICE}${DEEP}${ALIKE}${Object.entries(ROWS).map(([name, r]) => `theorem ${name} ${r.lean}\n`).join("")}end HidProofs\n`)
  const out = join(dir, "report.json")
  // The generated library holds a private definition between `viaSafe` and `safe` (the translator writes none today):
  // Lean names it `_private.…`, so a search by name stops there. It is below `viaSafe`, as what Lean makes for itself is: a theorem that
  // rests on a definition of no declaration of the program is not PROVEN (T-P6-635).
  const real = processToolchain(resolveLake())
  const toolchain: LeanToolchain = {
    ...real,
    buildAsync: (workspace, targets, o) => {
      // The proofs have a workspace of their own, without the generated library.
      if (workspace.endsWith("/tsl-proofs")) return real.buildAsync!(workspace, targets, o)
      const file = join(workspace, "TsLeanProject/A.lean")
      const text = readFileSync(file, "utf8")
      const at = text.indexOf("def viaSafe ")
      if (at >= 0 && !text.includes("private def")) {
        writeFileSync(file, `${text.slice(0, at)}private def viaSafe.between {ε : Type} (n : TsLean.JsNum) : TsLean.JsResult ε Bool := TsLeanProject.A.safe n\n${text.slice(at).replace("← TsLeanProject.A.safe n", "← viaSafe.between n")}`)
      }
      return real.buildAsync!(workspace, targets, o)
    },
  }
  const run = await verifyInProcess(["--project", join(tsProject({ "a.ts": TS }), "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], toolchain)
  printed = run.stdout
  report = jsonFrom<Document>(run, out)
}, 600000)

const theorem = (name: string): Theorem => {
  const t = report.theorems.find((x) => x.name === `HidProofs.${name}`)
  if (t === undefined) throw new Error(`no theorem ${name}`)
  return t
}

describe("ts-lean verify: what a theorem assumes of an external (T-P6-454)", () => {
  it("every theorem of the rows is true: the audit is clean and each is PROVEN", () => {
    expect(report.steps.map((s) => s.status), printed).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(report.verdict).toBe("pass")
    expect(Object.keys(ROWS).map((name) => [name, theorem(name).status])).toEqual(Object.keys(ROWS).map((name) => [name, "PROVEN"]))
    expect(validateReport(report)).toEqual([])
  })

  it("what a declaration reaches goes through a private definition of the generated library", () => {
    const row = report.declarations.find((d) => d.id === "v:a.ts#viaSafe")!
    expect(row.deps).toContain("v:a.ts#safe")
    expect(row.opaques).toEqual([SAFE])
  })

  it("a statement too large to be walked to its end counts as assuming, and the register names where the walk stopped", () => {
    expect(theorem("twice3").hypotheses).toEqual([])
    const t = theorem("twice14")
    expect(t.externals).toEqual([SAFE])
    expect(t.hypotheses.length).toBeGreaterThan(0)
    for (const h of t.hypotheses) {
      expect([h.kind, h.externals]).toEqual(["external", [SAFE]])
      expect(report.assumptions.find((a) => a.id === h.register)!.statement).toMatch(/it may be inside HidProofs\.Twice\d+ \(not followed\)$/)
    }
  })

  it("a statement whose walk fails counts whole as assuming, by a text of its own", () => {
    expect(theorem("deep_mention").hypotheses).toEqual([])
    expect(theorem("too_deep0").statement).toBe("the statement of HidProofs.too_deep0, which Lean cannot print")
    const found = [["too_deep0", SAFE], ["too_deep1", "HidProofs.secret"]].map(([name, external]) => {
      const t = theorem(name!)
      expect(t.externals).toEqual([external])
      expect(t.hides.map((h) => h.what)).toContain("something in a term that is too deep for Lean to follow")
      expect(t.hypotheses.map((h) => [h.kind, h.externals])).toEqual([["external", [external]]])
      return report.assumptions.find((a) => a.id === t.hypotheses[0]!.register)!.statement
    })
    expect(found).toEqual([
      `a hypothesis on opaque external(s) ${SAFE.replace("TsLeanProject.External.", "")}: a part of the statement of HidProofs.too_deep0 that Lean cannot print; it may be inside Eq (not followed)`,
      "a hypothesis on opaque external(s) HidProofs.secret: a part of the statement of HidProofs.too_deep1 that Lean cannot print; it may be inside Eq (not followed)",
    ])
  })

  it("two assumptions share an entry of the register only when they are the same proposition, however Lean prints them", () => {
    const ids = (name: string): readonly string[] => theorem(name).hypotheses.filter((h) => h.kind === "external").map((h) => h.register!)
    const entry = (id: string) => report.assumptions.filter((a) => a.id === id)
    // Printed alike, and not the same.
    for (const names of [["deep_a", "deep_b", "deep_c"], ["implicit_a", "implicit_b"], ["definition_a", "definition_b"], ["variable_a", "variable_b"], ["type_a", "type_b"]]) {
      const found = names.flatMap(ids)
      expect(found, names[0]).toHaveLength(names.length)
      expect(new Set(found).size, names[0]).toBe(names.length)
      for (const [i, id] of found.entries()) {
        expect(entry(id)).toHaveLength(1)
        if (i > 0) expect(entry(id)[0]!.statement).toContain(`not the same proposition as others with this name: it is the one of theorem HidProofs.${names[i]}`)
      }
    }
    expect(entry(ids("deep_c")[0]!)[0]!.statement).toContain("external(s) HidProofs.secret: ")
    expect(new Set(ids("two_in_one")).size).toBe(2)
    expect(new Set(ids("inside_one")).size).toBe(2)
    // The same, in whatever order the variables are bound.
    expect(ids("two_in_one")).toEqual([...ids("implicit_a"), ...ids("implicit_b")])
    expect(ids("same_a")).toEqual(ids("variable_a"))
    expect(ids("same_b")).toContain(ids("variable_a")[0])
  })

  it.each(Object.entries(ROWS))("%s", (name, row) => {
    const t = theorem(name)
    const external = t.hypotheses.filter((h) => h.kind === "external")
    expect(external.map((h) => h.externals)).toEqual(row.assumes)
    expect(t.hypotheses.filter((h) => h.kind === "premise").map((h) => h.binder)).toEqual(row.premises ?? [])
    // Each assumption is in the register, and the theorem rests on it.
    const registered = [...new Set(external.map((h) => h.register))].sort()
    expect(t.assumptions.filter((a) => a.startsWith("h:"))).toEqual(registered)
    // Whatever the statement reaches is named, assumed or not.
    expect(t.externals).toEqual(row.reaches ?? [...new Set(row.assumes.flat())].sort())
    // A reader of the printed report sees both.
    const short = (e: string): string => e.replace("TsLeanProject.External.", "")
    const assumed = [...new Set(row.assumes.flat())].sort()
    const only = t.externals.filter((e) => !assumed.includes(e))
    expect(printed.split("\n").filter((l) => l.startsWith(`verify: theorem HidProofs.${name} `))).toEqual([
      ...(assumed.length === 0 ? [] : [`verify: theorem HidProofs.${name} assumes something of ${assumed.map(short).join(", ")}, which the model does not define`]),
      ...(only.length === 0 ? [] : [`verify: theorem HidProofs.${name} mentions ${only.map(short).join(", ")}, which the model does not define; no assumption about it was found in the statement`]),
    ])
    // What the text leaves out is reported next to it.
    expect(t.hides.map((h) => h.what.replace(/\s+/g, " "))).toEqual(row.hides ?? [])
    expect(printed.includes(`verify: the printed statement of HidProofs.${name} does not show: `)).toBe(row.hides !== undefined)
    if (row.inside !== undefined) expect(report.assumptions.find((a) => a.id === registered[0])!.statement).toContain(`${row.inside} (not followed)`)
  })
})
