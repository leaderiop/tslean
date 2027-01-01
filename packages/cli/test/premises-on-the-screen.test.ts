import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { neverLines, oneLine, premisesText } from "../src/theorem-words.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { opaqueJudgement } from "../../../tests/support/opaque-call.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-848: what `verify` says of the premises of a theorem. Every theorem below is true in Lean and PROVEN; the
 * only finding of the audits is `unproved`, a decision without a proof. One `verify --project` run answers all. */

removeScratch()

const TS = `export function safe(n: number): boolean {
  return ${opaqueJudgement("n")}
}
export function three(): number {
  return 3
}
`
/** More than one line of Lean's printer. */
const LONG = "∀ (first second third : JsNum), first = second → second = third → safe first = pure true ∧ safe second = pure true ∧ safe third = pure true"
const PRELUDE = `import TsLeanProject
open TsLean TsLeanProject
namespace Prm
abbrev safe (n : JsNum) : JsResult Unit Bool := A.safe n
abbrev three : JsResult Unit JsNum := A.three
def Long : Prop := ${LONG}
inductive Nobody : Type
structure Holder where
  who : Nobody
  size : Nat
inductive Even : Nat → Prop where
  | zero : Even 0
  | next : Even n → Even (n + 2)
def Odd_ : Prop := ∀ n : Nat, n < 100
instance unproved : Decidable Odd_ := .isFalse sorry
`

type Row = { readonly lean: string; readonly never?: { readonly binder: string; readonly premise: boolean } }
const ROWS: Readonly<Record<string, Row>> = {
  long_text: { lean: `(h : ${LONG}) : True := trivial` },
  long_definition: { lean: "(h : Long) : True := trivial" },
  long_premise: { lean: "(a b c d e f g : Nat) (h : a + b + c + d + e + f + g = 0 ∧ a + b + c + d + e + f = 0 ∧ a + b + c + d + e = 0 ∧ a + b + c + d = 0 ∧ a + b + c = 0 ∧ a + b = 0) : True := trivial" },
  two_spaces: { lean: '(s : String) (h : s = "a  b") : True := trivial' },
  five_premises: { lean: "(n : Nat) (a : n < 5) (b : n < 6) (c : n < 7) (d : n < 8) (e : n < 9) : n < 9 := e" },
  // Nobody can give the input or the premise.
  other_answer: { lean: "(h : three = pure (.int 4)) : three = pure (.int 5) := by cases h", never: { binder: "h", premise: true } },
  closed_and_false: { lean: "(n : Nat) (h : 2 + 2 = 5) : n = 0 := by contradiction", never: { binder: "h", premise: true } },
  index_of_none: { lean: "(i : Fin 0) : i = i := rfl", never: { binder: "i", premise: false } },
  index_behind_exists: { lean: "(h : ∃ i : Fin 0, i = i) : True := trivial", never: { binder: "h", premise: true } },
  empty_type: { lean: "(n : Nat) (x : Nobody) : n = n := rfl", never: { binder: "x", premise: false } },
  empty_field: { lean: "(x : Holder) : x = x := rfl", never: { binder: "x", premise: false } },
  no_constructor_fits: { lean: "(h : Even 1) : True := trivial", never: { binder: "h", premise: true } },
  on_an_earlier_input: { lean: "(n : Nat) (h : n.succ = 0) : n = 7 := by cases h", never: { binder: "h", premise: true } },
  // It can hold, or nobody knows.
  right_answer: { lean: "(h : three = pure (.int 3)) : three = pure (.int 3) := h" },
  empty_list_of_nobody: { lean: "(xs : List Nobody) : xs = xs := rfl" },
  one_index: { lean: "(i : Fin 1) : i = i := rfl" },
  of_an_input: { lean: "(n : Nat) (h : n < 5) : n < 6 := Nat.lt_succ_of_lt h" },
  together_only: { lean: "(n : Nat) (a : n < 2) (b : 3 < n) : True := trivial" },
  not_decided: { lean: "(h : ∀ n : Nat, n < 100) : True := trivial" },
  instance_by_sorry: { lean: "(h : Odd_) : True := trivial" },
}
type Document = {
  theorems: { name: string; status: string; hypotheses: { binder: string; kind: string; type: string; register?: string }[]; never?: { binder: string; type: string; premise: boolean } }[]
  assumptions: { id: string; kind: string; statement: string }[]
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
  it("writes short premises out, counts long ones, and says nothing where there is none", () => {
    expect(rowOf("of_an_input")).toContain("Prm.of_an_input: PROVEN (the run as a whole failed: the step audit failed for Prm.unproved) · under 1 premise: `n < 5` · rests on ")
    expect(rowOf("two_spaces")).toContain(' · under 1 premise: `s = "a  b"` · ')
    expect(of("long_premise").hypotheses[0]!.type).toContain("\n")
    expect(rowOf("long_premise")).toContain(" · under 1 premise: see the report · ")
    expect(rowOf("five_premises")).toContain(" · under 5 premises: `n < 5`, `n < 6`, `n < 7`, and 2 more in the report · ")
    expect(rowOf("one_index")).not.toContain("premise")
  })
  it("does not count what is assumed of code outside the model as a premise", () => {
    expect(rowOf("long_text")).not.toContain("premise")
  })
})

describe("an input or a premise that never is there", () => {
  it.each(Object.entries(ROWS))("%s", (name, { never }) => {
    const t = of(name)
    const line = printed.split("\n").filter((l) => l.startsWith(`verify: theorem Prm.${name} SAYS NOTHING`))
    if (never === undefined) {
      expect(t).not.toHaveProperty("never")
      expect(line).toEqual([])
      return
    }
    expect(t.status).toBe("PROVEN")
    expect(t.never).toMatchObject(never)
    expect(line).toHaveLength(1)
    expect(line[0]).toContain(never.premise ? `its premise \`${t.never!.type}\` never holds` : `there is no value for its input \`${never.binder} : ${t.never!.type}\``)
  })
  it("is checked in a report that is read", () => {
    const broken = structuredClone(report)
    broken.theorems.find((t) => t.name === "Prm.index_of_none")!.never = { binder: "i", type: "Fin 0", premise: "no" as unknown as boolean }
    expect(validateReport(broken).join("\n")).toMatch(/never\.premise: not a boolean/)
  })
})

it("the words, where a premise is as long as the row allows and one more", () => {
  const premise = (type: string) => ({ kind: "premise", type })
  expect(oneLine("a\n      b  c\nd")).toBe("a b  c d")
  expect(premisesText([premise("x".repeat(80))])).toBe(` · under 1 premise: \`${"x".repeat(80)}\``)
  expect(premisesText([premise("x".repeat(81)), premise("p\n  q")])).toBe(" · under 2 premises: `p q`, and 1 more in the report")
  expect(premisesText([{ kind: "external", type: "p" }])).toBe("")
  expect(neverLines("verify", [{ name: "T" }, { name: "U", never: { binder: "h", type: "a\n  b", premise: true } }])).toEqual(["verify: theorem U SAYS NOTHING: its premise `a b` never holds"])
})
