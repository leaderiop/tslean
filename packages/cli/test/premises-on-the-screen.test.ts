import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { JUDGE, mayBeMissing } from "../src/lean/judge.ts"
import { givenText, neverLines, oneLine } from "../src/theorem-words.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { opaqueJudgement } from "../../../tests/support/opaque-call.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-848: what `verify` says of what a theorem is given. Every theorem below is true in Lean and PROVEN, but for `not_proven`; the
 * other finding of the audits is `unproved`, a decision without a proof. One `verify --project` run answers all. */

removeScratch()

const TS = `export function safe(n: number): boolean {
  return ${opaqueJudgement("n")}
}
export function three(): number {
  return 3
}
export function add(a: number, b: number): number {
  return a + b
}
export function first(xs: readonly number[]): number {
  return xs[0] ?? 0
}
export function pair(): { readonly left: number } {
  return { left: 1 }
}
`
/** More than one line of Lean's printer. */
const LONG = "∀ (first second third : JsNum), first = second → second = third → safe first = pure true ∧ safe second = pure true ∧ safe third = pure true"
const PRELUDE = `import TsLeanProject
open TsLean TsLeanProject
namespace Prm
abbrev safe (n : JsNum) : JsResult Unit Bool := A.safe n
abbrev three : JsResult Unit JsNum := A.three
abbrev add (a b : JsNum) : JsResult Unit JsNum := A.add a b
abbrev first (xs : List JsNum) : JsResult Unit JsNum := A.first xs
def Long : Prop := ${LONG}
inductive Nobody : Type
structure Holder where
  who : Nobody
  size : Nat
inductive Even : Nat → Prop where
  | zero : Even 0
  | next : Even n → Even (n + 2)
def Odd_ : Prop := ∀ n : Nat, n < 100
def Fine (a : JsNum) : Prop := a = .int 1 ∧ a = .int 2
class Good (a : JsNum) : Prop where
  bad : False
instance unproved : Decidable Odd_ := .isFalse sorry
`

/** `never`: the binder of the input or premise that never is there; `null`: only all together never are. `equates`: does the statement say that values are equal
 * which Node may tell apart (`merged-values.test.ts` has the rows of the equalities themselves)? */
type Row = { readonly lean: string; readonly never?: string | null; readonly equates?: boolean }
const ROWS: Readonly<Record<string, Row>> = {
  long_text: { lean: `(h : ${LONG}) : True := trivial` },
  long_definition: { lean: "(h : Long) : True := trivial" },
  long_premise: { lean: "(a b c d e f g : Nat) (h : a + b + c + d + e + f + g = 0 ∧ a + b + c + d + e + f = 0 ∧ a + b + c + d + e = 0 ∧ a + b + c + d = 0 ∧ a + b + c = 0 ∧ a + b = 0) : True := trivial" },
  two_spaces: { lean: '(s : String) (h : s = "a  b") : True := trivial' },
  five_premises: { lean: "(n : Nat) (a : n < 5) (b : n < 6) (c : n < 7) (d : n < 8) (e : n < 9) : n < 9 := e" },
  // Nobody can give the input or the premise.
  other_answer: { lean: "(h : three = pure (.int 4)) : three = pure (.int 5) := by cases h", never: "h" },
  closed_and_false: { lean: "(n : Nat) (h : 2 + 2 = 5) : n = 0 := by contradiction", never: "h" },
  index_of_none: { lean: "(i : Fin 0) : three = pure (.int 2) := i.elim0", never: "i" },
  index_behind_exists: { lean: "(h : ∃ i : Fin 0, i = i) : True := trivial", never: "h" },
  empty_type: { lean: "(n : Nat) (x : Nobody) : n = n := rfl", never: "x" },
  empty_behind_a_list: { lean: "(x : List Nat × Fin 0) : x = x := rfl", never: "x" },
  empty_behind_an_option: { lean: "(x : Option Nat × Nobody) : x = x := rfl", never: "x" },
  empty_field: { lean: "(x : Holder) : x = x := rfl", never: "x" },
  no_constructor_fits: { lean: "(h : Even 1) : True := trivial", never: "h" },
  on_an_earlier_input: { lean: "(n : Nat) (h : n.succ = 0) : n = 7 := by cases h", never: "h" },
  just_false: { lean: "(h : False) : three = pure (.int 2) := h.elim", never: "h" },
  below_zero: { lean: "(n : Nat) (h : n < 0) : three = pure (.int 2) := absurd h (Nat.not_lt_zero n)", never: "h" },
  not_itself: { lean: ": ∀ x : JsNum, x ≠ x → add x x = pure (.int 2) := fun _ h => absurd rfl h", never: "a" },
  in_no_list: { lean: ": ∀ x ∈ ([] : List JsNum), add x x = pure (.int 2) := by intro x h; cases h", never: "a" },
  less_than_itself: { lean: "(x : { n : Int // n < n }) : three = pure (.int 2) := absurd x.2 (Int.lt_irrefl _)", never: "x" },
  two_answers: { lean: "(a : JsNum) (h : a = .int 1) (k : a = .int 2) : add a a = pure (.int 9) := by rw [h] at k; cases k", never: null },
  two_numbers_of_a_call: { lean: "(f : Nat → JsNum) (h : f 0 = .int 1) (k : f 0 = .int 2) : True := trivial", never: null },
  two_texts_of_a_call: { lean: '(f : Nat → Option String) (h : f 0 = some "a") (k : f 0 = some "b") : True := trivial', never: null },
  behind_another: { lean: "(a : JsNum) (h : ∃ n : Nat, 0 < n) (k : Fine a) : True := trivial", never: "k" },
  two_answers_in_one: { lean: "(a : JsNum) (h : Fine a) : add a a = pure (.int 9) := by have := h.1.symm.trans h.2; cases this", never: "h" },
  between_neighbours: { lean: "(n : Nat) (a : n < 2) (b : 3 < n) : True := trivial", never: null },
  no_instance: { lean: "(a : JsNum) [Good a] : add a a = pure (.int 9) := (Good.bad (a := a)).elim", never: "inst" },
  behind_the_colon: { lean: ": three = pure (.int 2) → first [] = pure (.int 5) := by intro h; cases h", never: "a" },
  any_universe: { lean: "(α : Type _) (x : α) (h : x ≠ x) : True := trivial", never: "h" },
  // It can hold, or nobody knows.
  right_answer: { lean: "(h : three = pure (.int 3)) : three = pure (.int 3) := h" },
  one_of_two: { lean: "(a : JsNum) (h : a = .int 1) : add a a = pure (.int 2) := by rw [h]; rfl" },
  empty_list_of_nobody: { lean: "(xs : List Nobody) : xs = xs := rfl" },
  one_index: { lean: "(i : Fin 1) : i = i := rfl" },
  of_an_input: { lean: "(n : Nat) (h : n < 5) : n < 6 := Nat.lt_succ_of_lt h" },
  not_decided: { lean: "(h : ∀ n : Nat, n < 100) : True := trivial" },
  // What a library says of a proposition is not asked: its instance has no proof here.
  instance_by_sorry: { lean: "(h : Odd_) : True := trivial" },
  // The conclusion holds without the program. That is not searched for, and nothing is said.
  of_the_conclusion: { lean: ": three = pure (.int 2) ∨ True := Or.inr trivial" },
  // Nobody proved it, so there is nothing to add to.
  not_proven: { lean: "(h : 2 + 2 = 5) : three = pure (.int 2) := sorry" },
  // "Equal" without an equality (gate 0, t21).
  member: { lean: ": A.pair (ε := Unit) ∈ [A.pair (ε := Unit)] := List.mem_singleton.mpr rfl", equates: true },
  member_number: { lean: ": three ∈ [three] := List.mem_singleton.mpr rfl", equates: false },
  member_unit: { lean: ": (58 : UInt16) ∈ [(58 : UInt16)] := List.mem_singleton.mpr rfl", equates: false },
  by_an_order: { lean: "(f g : Nat → Nat) [Ord (Nat → Nat)] (_ : compare f g = .eq) : 0 ≤ 1 := Nat.zero_le _", equates: true },
  by_a_hash: { lean: "(f g : Nat → Nat) [Hashable (Nat → Nat)] (_ : hash f = hash g) : 0 ≤ 1 := Nat.zero_le _", equates: false },
  no_two_alike: { lean: ": [A.pair (ε := Unit)].Nodup := by simp", equates: true },
  no_two_numbers: { lean: ": [three].Nodup := by simp", equates: false },
  another_order: { lean: ": [A.pair (ε := Unit)].Perm [A.pair (ε := Unit)] := .refl _", equates: true },
  handed_on: { lean: "(P : (List (Nat → Nat) → Prop) → Prop) (h : P List.Nodup) : P List.Nodup := h", equates: true },
  by_a_given_way: { lean: "(f : Nat → Nat) [BEq (Nat → Nat)] : ([] : List (Nat → Nat)).count f = 0 := rfl", equates: true },
  count_of_numbers: { lean: "(n : Nat) : ([] : List Nat).count n = 0 := rfl", equates: false },
  compares_nothing: { lean: ": ∃ f : Nat → Nat, [f].isEmpty = false ∧ (some f).isSome = true := ⟨id, rfl, rfl⟩", equates: false },
}
type Document = {
  theorems: { name: string; status: string; hypotheses: { binder: string; kind: string; type: string; register?: string }[]; inputs: { binder: string; type: string; premise: boolean }[]; never?: number | null; equates: boolean }[]
  assumptions: { id: string; kind: string; statement: string }[]
  steps: { step: string; detail: string }[]
}
let report: Document
let printed = ""
const of = (name: string): Document["theorems"][number] => report.theorems.find((t) => t.name === `Prm.${name}`)!
const rowOf = (name: string): string => printed.split("\n").find((line) => line.includes(`Prm.${name}: `))!

beforeAll(async () => {
  const dir = tempDir("tsl-premises-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  writeFileSync(join(proofDir, "Prm.lean"), `${PRELUDE}${Object.entries(ROWS).map(([name, r]) => `theorem ${name} ${r.lean}\n`).join("")}end Prm\n`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(tsProject({ "a.ts": TS }), "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "Prm", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = jsonFrom<Document>(run, out)
}, 600000)

it("the library stands behind the wall, and what it holds is read as plain data: the remarks below are about such a library (T-P6-474)", () => {
  const build = report.steps.find((step) => step.step === "build")!.detail
  expect(build).toContain("(the code of the proofs ran behind a wall)")
  expect(build).toMatch(/; \d+ declarations of 1 modules read as plain data/)
  expect(report.theorems.filter((t) => t.never !== undefined).length).toBeGreaterThan(10)
})

describe("a hypothesis that Lean prints over several lines", () => {
  it("has an entry of one line, and the report has the text as Lean printed it", () => {
    const [h] = of("long_text").hypotheses
    expect(h!.type).toContain("\n")
    expect(h!.register).toBe(`h:${h!.type.split("\n").map((line, i) => (i === 0 ? line : line.trimStart())).join(" ")}`)
    const entry = report.assumptions.find(({ id }) => id === h!.register)!
    expect(entry.kind).toBe("external-hypothesis")
    expect(entry.statement).not.toContain("\n")
    expect(validateReport(report)).toEqual([])
  })
  it("with a definition has the definition's name", () => {
    expect(of("long_definition").hypotheses.map(({ register }) => register)).toEqual(["h:Prm.Long"])
  })
})

describe("the row of a theorem", () => {
  it("has every input with its type and every premise, and a long one by its name", () => {
    expect(rowOf("of_an_input")).toContain(" · for every `n : Nat` · under 1 premise: `n < 5` · rests on ")
    expect(rowOf("index_of_none")).toContain(" · for every `i : Fin 0` · rests on ")
    expect(rowOf("two_spaces")).toContain(' · under 1 premise: `s = "a  b"` · ')
    expect(of("long_premise").hypotheses[0]!.type).toContain("\n")
    expect(rowOf("long_premise")).toContain(" · for every `a b c d e f g : Nat` · under 1 premise: `h` (see the report) · ")
    expect(rowOf("five_premises")).toContain(" · under 5 premises: `n < 5`, `n < 6`, `n < 7`, `n < 8`, `n < 9` · ")
    expect(rowOf("member")).not.toMatch(/premise|for every/)
  })
  it("does not count what is assumed of code outside the model as a premise", () => {
    expect(of("long_text").inputs.map(({ binder }) => binder)).toEqual(["h"])
    expect(rowOf("long_text")).not.toContain("premise")
  })
})

describe("what nobody can give", () => {
  it.each(Object.entries(ROWS).filter(([, { equates }]) => equates === undefined))("%s", (name, { never }) => {
    const t = of(name)
    const line = printed.split("\n").filter((l) => l.startsWith(`verify: theorem Prm.${name} SAYS NOTHING: `))
    if (never === undefined) {
      expect(t).not.toHaveProperty("never")
      expect(line).toEqual([])
      return
    }
    expect(t.status).toBe("PROVEN")
    const one = typeof t.never === "number" ? t.inputs[t.never]! : null
    expect(one?.binder ?? null).toBe(never)
    expect(line).toHaveLength(1)
    expect(line[0]).toContain(one === null ? "its inputs and premises can never be given together" : one.premise ? `its premise \`${one.type}\` can never hold` : `there is no value for its input \`${never} : ${one.type}\``)
  })
  it("is checked in a report that is read", () => {
    const withThat = (never: unknown, premise: unknown = false): string => {
      const broken = structuredClone(report)
      Object.assign(broken.theorems.find((t) => t.name === "Prm.index_of_none")!, { never, inputs: [{ binder: "i", type: "Fin 0", premise }] })
      return validateReport(broken).join("\n")
    }
    expect(withThat(0)).toBe("")
    expect(withThat(null)).toBe("")
    for (const wrong of [1, -1, "0", undefined]) expect(withThat(wrong)).toMatch(/never: neither null nor the place of an input/)
    expect(withThat(0, "no")).toMatch(/inputs\[0\]\.premise: not a boolean/)
  })
})

describe("a statement that compares without an equality", () => {
  it.each(Object.entries(ROWS).filter(([, { equates }]) => equates !== undefined))("%s", (name, { equates }) => {
    expect(of(name)).toMatchObject({ status: "PROVEN", equates })
  })
})

describe("what the search says counts only when the kernel takes it", () => {
  const searched = (search: string): readonly string[] => {
    const text = `#eval TslInspect.reporting fun report => do\n  TslNever.run (← TslInspect.libraries #[\`TsLean]) #[\`\`absurd, \`\`Fin.elim0, \`\`Nat.le_of_lt] report (fun claim => ${search})\n`
    const run = processToolchain(resolveLake()).inspect(process.cwd(), { name: "never", file: "Never.lean", text, library: JUDGE })
    expect(run.lines.join("\n")).not.toMatch(/error/)
    expect(run.exit).toBe(0)
    return run.report!
  }
  it("an honest search: both premises of `absurd` together, the input of `Fin.elim0`, nothing of `Nat.le_of_lt`", () => {
    expect(searched("TslNever.found? claim").map((line) => JSON.parse(line.slice("TSL_NEVER ".length)) as unknown)).toEqual([{ theorem: "absurd", one: null }, { theorem: "Fin.elim0", one: 1 }])
  }, 120_000)
  it.each([
    ["a proof by `sorry`", "return some (← Lean.Meta.mkSorry claim false)"],
    ["a proof of something else", "return some (Lean.mkConst ``True.intro)"],
    ["a proof with a hole", "return some (← Lean.Meta.mkFreshExprMVar claim)"],
    ["a proof by what compiled code answers", "return some (Lean.mkApp2 (Lean.mkConst ``False.elim [.zero]) claim (Lean.mkApp3 (Lean.mkConst ``Lean.ofReduceBool) (Lean.mkConst ``false) (Lean.mkConst ``true) (Lean.mkApp2 (Lean.mkConst ``Eq.refl [1]) (Lean.mkConst ``Bool) (Lean.mkConst ``true))))"],
    ["an error", 'throwError "no"'],
  ])("%s gives no remark", (_, search) => {
    expect(searched(search)).toEqual([])
  }, 120_000)
})

it("no search starts where each input surely has a value, and one starts for whatever is not known to", () => {
  const given = (...types: readonly string[]) => types.map((type, i) => ({ binder: `x${i}`, type, premise: false }))
  for (const types of [[], ["Nat"], ["Type", "x0", "List (Fin 0)", "Option (List (Fin 0) × Fin 0)"], ["Type u_1", "TsLean.JsNum", "Option Prm.Nobody"]]) expect(mayBeMissing(given(...types))).toBe(false)
  for (const types of [["Fin 0"], ["Nat", "Prm.Nobody"], ["Type", "x1"], ["Nat → Fin 0"], ["Natural"], ["Nat × Fin 0"], ["List Nat × Fin 0"], ["Option Nat × Prm.Nobody"], ["List Nat → Fin 0"], ["List (Nat) × (Fin 0)"], ["{ n : Nat // n < 0 }"]]) expect(mayBeMissing(given(...types))).toBe(true)
  expect(mayBeMissing([{ binder: "h", type: "Nat", premise: true }])).toBe(true)
})

it("the words, where a type is as long as the row allows and one more", () => {
  const given = (binder: string, type: string, premise: boolean) => ({ binder, type, premise })
  const text = (...inputs: ReturnType<typeof given>[]): string => givenText({ hypotheses: [], inputs })
  expect(oneLine("a\n      b  c\nd")).toBe("a b  c d")
  expect(text(given("h", "x".repeat(80), true))).toBe(` · under 1 premise: \`${"x".repeat(80)}\``)
  expect(text(given("h", "x".repeat(81), true), given("k", "p\n  q", true))).toBe(" · under 2 premises: `h` (see the report), `p q`")
  expect(text(given("a", "Nat", false), given("b", "y".repeat(81), false), given("c", "Nat", false))).toBe(" · for every `a c : Nat`, `b` (see the report)")
  expect(givenText({ hypotheses: [{ kind: "external", binder: "h", type: "p" }], inputs: [given("h", "p", true)] })).toBe("")
  const lines = (never: number | null, ...inputs: ReturnType<typeof given>[]): string[] => neverLines("verify", [{ name: "T", hypotheses: [] }, { name: "U", hypotheses: [], inputs, never }])
  expect(lines(0, given("h", "a\n  b", true))).toEqual(["verify: theorem U SAYS NOTHING: its premise `a b` can never hold"])
  expect(lines(null, given("x", "A", false), given("y", "B", false))).toEqual(["verify: theorem U SAYS NOTHING: its inputs can never be given together"])
  expect(lines(null, given("h", "A", true), given("k", "B", true))).toEqual(["verify: theorem U SAYS NOTHING: its premises can never hold together"])
})
