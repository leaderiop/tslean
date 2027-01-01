import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { textSummary, validateReport } from "../src/commands/verify.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { TheoremBoundary } from "../src/claims.ts"
import { ASSUMPTION_FAMILIES } from "../src/assumption-families.ts"
import { ASSUMPTION_WORDS, BOUNDARY_WORDS, assumptionsText } from "../src/theorem-words.ts"
import type { AssumptionKind } from "../src/theorem-words.ts"
import { realmReliance, tslC3 } from "../src/tsl-c3.ts"
import { REPO, removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-593: who reads only the screen does not take a theorem about the model for one about Node. Every theorem below is true in Lean
 * and PROVEN. The model stops in `caught` and `tag` for the arguments used here, and Node answers 1. */

removeScratch()

const TS = `type Item = { readonly k: "item"; readonly tag: string }
type S = Item | { readonly k: "gap" }
const isItem = (s: S): s is Item => s.k.length > 0
const tagLength = (s: S): number => (isItem(s) ? s.tag.length : 0)
export function tag(s: S): number { try { return tagLength(s) } catch { return 1 } }
const size = (xs: readonly string[]): number => xs[0]!.length
export function caught(xs: readonly string[]): number { try { return size(xs) } catch { return 1 } }
export const half = (x: number): number => x / 2
export function thrower(x: number): number { if (x > 1) throw new Error("no"); return x }
export const apply = (f: (n: number) => number): number => f(1)
export interface Port { readonly ask: (n: number) => number; readonly most: number }
export const served = (p: Port): number => p.ask(1)
export const same = (s: string): string => s
`

const PRELUDE = `import TsLeanProject
open TsLean TsLeanProject
namespace P
abbrev R := JsResult JsString JsNum
def one : JsNum := .int 1
def two : R := A.half (.int 4)
def effect : Lib.Effect.EffM Unit JsString JsNum := fun _ => A.half (.int 4)
def port : JsResult TslValue A.Record_Port := do let n ← A.half (.int 4); pure ⟨fun m => pure m, n⟩
def handler : JsResult JsString (JsNum → R) := do let n ← A.half (.int 4); pure (fun _ => pure n)
def stopped : R := A.caught []
def Never (r : R) : Prop := run r ≠ some (.ok one)
def Answers (r : R) (n : JsNum) : Prop := run r = some (.ok n)
inductive Kept : Prop where
  | intro : run stopped ≠ some (.ok one) → Kept
def orOne (r : R) : JsNum := match run r with
  | some (.ok n) => n
  | _ => one
structure Box where
  inner : R
  sound : True
theorem sound (_ : R) : True := .intro
noncomputable def twoIf (p : Prop) : JsNum := open Classical in if p then .int 2 else one
abbrev Outcome := Option (Except (JsFault JsString) JsNum)
def answer : Outcome := some (.ok one)
def written (o : Outcome) : StateT (Option (Except (JsFault JsString) JsNum)) (JsResult JsString) Unit := fun _ => ExceptT.mk (some (.ok ((), o)))
def gone : R := ExceptT.mk (some (.error (.model .unsupported)))
def catching : Bind (JsResult JsString) := ⟨fun r next => match run r with
  | some (.ok n) => next n
  | _ => ExceptT.mk none⟩
${Array.from({ length: 14 }, (_, k) => `def Twice${k} : Prop := ${k === 0 ? "Answers two (.int 2)" : `Twice${k - 1} ∧ Twice${k - 1}`}\ntheorem twice${k} : Twice${k} := ${k === 0 ? "rfl" : `⟨twice${k - 1}, twice${k - 1}⟩`}\n`).join("")}`

/** Each theorem without its name. These say that a call answered, or have nothing in them that can stop: Node has them where the model does. */
const HOLDS: Readonly<Record<string, string>> = {
  value: ": run two = some (.ok (.int 2)) := rfl",
  value_pure: ": two = pure (.int 2) := rfl",
  value_first: ": some (.ok (.int 2)) = run two := rfl",
  value_exists: ": ∃ n, run two = some (.ok n) ∧ n ≠ one := ⟨.int 2, rfl, by decide⟩",
  value_is_ok: ": isOk two := ⟨.int 2, rfl⟩",
  value_definition: ": Answers two (.int 2) := rfl",
  value_let: ": let r := two; run r = some (.ok (.int 2)) := rfl",
  thrown: ": ∃ e, run (A.thrower (.int 2)) = some (.error (.thrown e)) := ⟨_, rfl⟩",
  both: ": run two = some (.ok (.int 2)) ∧ run (A.thrower one) = some (.ok one) := ⟨rfl, rfl⟩",
  one_of_two: ": run two = some (.ok (.int 2)) ∨ run two = some (.ok (.int 3)) := .inl rfl",
  of_a_list: "(s : JsString) (xs : List JsString) (h : xs = []) : xs.length = 0 ∧ run two = some (.ok (.int 2)) := ⟨by simp [h], rfl⟩",
  block: ": run (do let a ← two; A.half a) = some (.ok one) := rfl",
  block_map: ": run ((fun n => n) <$> two) = some (.ok (.int 2)) := rfl",
  block_of_a_record: ": run (do let p ← port; p.ask one : JsResult TslValue JsNum) = some (.ok one) := rfl",
  block_of_a_function: ": run (do let f ← handler; f one) = some (.ok (.int 2)) := rfl",
  block_seq: ": run ((fun _ n => n) <$> two <*> two) = some (.ok (.int 2)) := rfl",
  block_seq_left: ": run (two <* two) = some (.ok (.int 2)) := rfl",
  block_seq_right: ": run (two *> two) = some (.ok (.int 2)) := rfl",
  block_of_effects: ": run ((do let a ← effect; let b ← effect; pure (if a = b then a else one) : Lib.Effect.EffM Unit JsString JsNum) ()) = some (.ok (.int 2)) := rfl",
  block_made: ": run (ExceptT.mk (run two)) = some (.ok (.int 2)) := rfl",
  block_run: ": ExceptT.run two = some (.ok (.int 2)) := rfl",
  in_a_structure: ": run (Box.mk two (sound two)).inner = some (.ok (.int 2)) := rfl",
  no_stop_to_catch: ": run two = some (.ok (.int 2)) ∧ run (TsLean.tryCatch (pure one : R) (fun _ => pure one)) ≠ some (.ok (.int 2)) := ⟨rfl, by decide⟩",
  given: ": run (A.apply (fun n => pure n) : R) = some (.ok one) := rfl",
  given_any: "(f : JsNum → R) : 1 = 1 ∨ run (A.apply f) = some (.ok one) := .inl rfl",
  assumed_not: "(h : run stopped ≠ some (.ok one)) : run two = some (.ok (.int 2)) := rfl",
  assumed_never: ": Never stopped → 1 = 1 := fun _ => rfl",
  large: ": Twice6 := twice6",
}
/** These are true of the model because it stopped, or could be. */
const NOTED: Readonly<Record<string, string>> = {
  caught_never_one: ": run (A.caught [] : R) ≠ some (.ok one) := by decide",
  tag_never_one: ": run (A.tag (.gap {}) : R) ≠ some (.ok one) := by decide",
  not_one: ": ¬ run stopped = some (.ok one) := by decide",
  to_false: ": run stopped = some (.ok one) → False := by decide",
  never_definition: ": Never stopped := by unfold Never; decide",
  never_inductive: ": Kept := .intro (by decide)",
  not_isOk: ": ¬ isOk stopped := by intro ⟨_, h⟩; cases h",
  differs: ": run stopped ≠ run two := by decide",
  same_stop: ": run stopped = run (A.size [] : R) := rfl",
  stop_said: ": run stopped = some (.error (.model .unsupported)) := rfl",
  some_error: ": ∃ e, run stopped = some (.error e) := ⟨_, rfl⟩",
  one_or_not: ": run stopped = some (.ok one) ∨ run stopped ≠ some (.ok one) := .inr (by decide)",
  both_or_not: ": run two = some (.ok (.int 2)) ∧ run stopped ≠ some (.ok one) := ⟨rfl, by decide⟩",
  said_of_a_fault: ": 1 = 2 → run stopped = some (.error (Classical.choice ⟨.thrown ⟨#[]⟩⟩)) := fun h => absurd h (by decide)",
  exists_in_a_type: ": ∃ _ : PLift (orOne stopped = one), 1 = 1 := ⟨⟨rfl⟩, rfl⟩",
  not_exists_in_a_type: ": ¬ ∃ _ : PLift (orOne stopped ≠ one), 1 = 1 := fun ⟨⟨h⟩, _⟩ => h rfl",
  gone_never_one: ": run two = some (.ok (.int 2)) ∧ run gone ≠ some (.ok one) := ⟨rfl, by decide⟩",
  any_gone_never_one: "(e : ModelError) : run two = some (.ok (.int 2)) ∧ run (ExceptT.mk (some (.error (.model e))) : R) ≠ some (.ok one) := ⟨rfl, by intro h; cases h⟩",
  iff: ": run stopped = some (.ok one) ↔ 1 = 2 := by decide",
  assumed_answer: "(h : run stopped = some (.ok one)) : 1 = 2 := by revert h; decide",
  assumed_answer_inside: ": 1 = 1 ∧ (Answers stopped one → 1 = 2) := ⟨rfl, by unfold Answers; decide⟩",
  assumed_not_never: ": ¬ Never two → 1 = 1 := fun _ => rfl",
  assumed_of_all: "(h : ∀ f : JsNum → R, run (A.apply f) ≠ some (.ok one)) : 1 = 1 := rfl",
  some_function: ": ∃ f : JsNum → R, run (A.apply f) = some (.ok one) := ⟨fun n => pure n, rfl⟩",
  function_of_any: "(f : JsNum → R) : f one = f one ∧ run two = some (.ok (.int 2)) := ⟨rfl, rfl⟩",
  some_program: ": ∃ r : R, r = stopped ∧ 1 = 1 := ⟨_, rfl, rfl⟩",
  in_a_type: "(n : { n : JsNum // run stopped = some (.ok n) }) : 1 = 2 := by obtain ⟨_, h⟩ := n; cases h",
  looked_at: ": orOne stopped = one := rfl",
  looked_at_in_argument: ": run (A.thrower (orOne stopped)) = some (.ok one) := rfl",
  looked_at_in_function: ": run (A.apply (fun n => match run stopped with | some (.ok m) => pure m | _ => pure n) : R) = some (.ok one) := rfl",
  looked_at_in_answer: ": run (A.thrower one) = some (.ok (orOne stopped)) := rfl",
  looked_at_by_recursor: "(f : JsFault JsString) : run two = some (.ok (.int 2)) ∧ run (JsFault.rec (motive := fun _ => R) (fun _ => pure one) (fun _ => pure one) f) = some (.ok one) := ⟨rfl, by cases f <;> rfl⟩",
  looked_at_as_a_claim: ": run (A.thrower (twoIf (isOk (A.caught [] : R)))) = some (.ok one) := by have h : ¬ isOk (A.caught [] : R) := (by intro ⟨_, h⟩; cases h); simp only [twoIf, if_neg h]; rfl",
  looked_at_by_toolchain: ": ((run stopped).filter (fun _ => false)).or (some (.ok one)) = some (.ok one) := rfl",
  thrown_away_by_map: ": ((fun _ => .ok one) <$> run stopped : Outcome) = answer := rfl",
  thrown_away_by_seq: ": (run stopped *> answer) = answer := rfl",
  thrown_away_by_bind: ": (do let _ ← run stopped; answer) = answer := rfl",
  thrown_away_by_seq_left: ": (answer <* run stopped) = answer := rfl",
  thrown_away_by_another_monad: ": (do let _ ← (ExceptT.mk (some (.ok one)) : ExceptT String Option JsNum); let _ ← ExceptT.mk ((fun _ => .ok one) <$> run stopped); pure one : ExceptT String Option JsNum).run = some (.ok one) := rfl",
  thrown_away_in_a_state: ": (written (run stopped) *> written answer) answer = written answer answer := rfl",
  thrown_away_as_a_value: ": run (do let _ ← (ExceptT.mk (some (.ok (run stopped))) : JsResult JsString Outcome); pure one) = answer := rfl",
  thrown_away_as_a_call: ": run (do let _ ← (ExceptT.mk (some (.ok stopped)) : JsResult JsString (JsResult JsString JsNum)); pure one) = answer := rfl",
  thrown_away_by_the_library: ": run (TsLean.Array.atIndex [run stopped, answer] one : JsResult JsString (Option Outcome)) = some (.ok (some answer)) := rfl",
  looked_at_by_cases: ": (JsFault.casesOn (motive := fun _ => R) (.model .unsupported : JsFault JsString) (fun _ => pure one) (fun _ => pure one) : R) = pure one ∧ run two = some (.ok (.int 2)) := ⟨rfl, rfl⟩",
  looked_at_by_instance: ": @Bind.bind (JsResult JsString) catching JsNum JsNum two (fun n => A.half n) = pure one := rfl",
  too_large: ": Twice13 := twice13",
}
interface Theorem { readonly name: string; readonly status: string; readonly boundaries: readonly TheoremBoundary[]; readonly assumptions: readonly string[] }
interface Document { readonly verdict: string; readonly theorems: readonly Theorem[]; readonly assumptions: readonly { readonly id: string; readonly kind: AssumptionKind }[] }
let report: Document
let printed: readonly string[] = []
let project = ""

beforeAll(async () => {
  const dir = tempDir("tsl-theorem-notes-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  project = tsProject({ "a.ts": TS })
  writeFileSync(join(proofDir, "P.lean"), `${PRELUDE}${Object.entries({ ...HOLDS, ...NOTED }).map(([name, lean]) => `theorem ${name} ${lean}\n`).join("")}end P\n`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "P", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout.split("\n")
  report = jsonFrom<Document>(run, out)
}, 600000)

const theorem = (name: string): Theorem => report.theorems.find((t) => t.name === `P.${name}`)!
/** The rows of a theorem: one below each declaration that it is about. */
const rowsOf = (name: string): readonly string[] => printed.filter((l) => l.startsWith(`    ${name}: `))
const summary = (doc: object, gate: boolean): readonly string[] =>
  textSummary(doc as Record<string, unknown>, gate, tslC3([]), realmReliance([], [])).split("\n")

describe("a theorem about the model beside Node (T-P6-593)", () => {
  it("Node answers 1 where the model stops", async () => {
    const js = (await import(join(project, "a.ts"))) as { caught: (xs: readonly string[]) => number; tag: (s: { k: string }) => number }
    expect([js.caught([]), js.tag({ k: "gap" })]).toEqual([1, 1])
  })

  it("every theorem of the rows is true of the model, and the report is valid", () => {
    expect(report.verdict, printed.join("\n")).toBe("pass")
    expect(validateReport(report)).toEqual([])
    expect(Object.keys({ ...HOLDS, ...NOTED }).filter((name) => theorem(name)?.status !== "PROVEN")).toEqual([])
  })

  it.each([...Object.keys(HOLDS).map((n) => [n, false] as const), ...Object.keys(NOTED).map((n) => [n, true] as const)])("%s: may be false in Node: %s", (name, noted) => {
    expect(theorem(name).boundaries).toEqual(["model-fault", ...(noted ? ["stop-unseen"] : []), "not-compared"])
    expect(rowsOf(`P.${name}`).length).toBeGreaterThan(0)
    for (const row of rowsOf(`P.${name}`)) expect(row.includes("MAY BE FALSE IN NODE"), row).toBe(noted)
  })

  it("the row names the functions in which the model may stop", () => {
    expect(rowsOf("P.caught_never_one")[0]).toContain(`${BOUNDARY_WORDS["model-fault"]} (caught, size)`)
  })

  it("without the table, each boundary has a line, and the theorems that may be false in Node are named", () => {
    const lines = summary(report, true)
    expect(lines.filter((l) => l.startsWith("    "))).toEqual([])
    const line = lines.find((l) => l.includes("boundary stop-unseen"))!
    const names = report.theorems.filter((t) => t.boundaries.includes("stop-unseen")).map((t) => t.name)
    expect(names).toContain("P.caught_never_one")
    expect(line).toBe(`verify: ${names.length} of ${report.theorems.length} theorems, boundary stop-unseen: ${BOUNDARY_WORDS["stop-unseen"]}: ${names.join(", ")}`)
    for (const b of ["model-fault", "not-compared"] as const) expect(lines.some((l) => l.endsWith(`boundary ${b}: ${BOUNDARY_WORDS[b]}`))).toBe(true)
    expect(lines.some((l) => l.includes("fidelity-refuted"))).toBe(false)
    const built = "verify: every theorem rests on the build of the proof library (b:proof-library-build): "
    expect(lines).toContain(`${built}its code ran behind a wall, and Lean's kernel checked its declarations as plain data; the wall, Lean and ts-lean are trusted for that`)
    // The proofs of this repository are built with the rights of the user.
    const own = { ...report, assumptions: report.assumptions.map((a) => (a.id === "b:proof-library-build" ? { ...a, statement: "building the proof library P runs its code with your rights" } : a)) }
    expect(summary(own, true)).toContain(`${built}it runs code of the library, which can change what this report says; use only one that you trust`)
  })

  it("a report with a boundary of no kind, or with stop-unseen alone, is refused", () => {
    const edited = (boundaries: readonly string[]) => validateReport({ ...report, theorems: report.theorems.map((t, i) => (i === 0 ? { ...t, boundaries } : t)) }).filter((p) => p.includes("boundaries"))
    expect(edited(["model-fault", "other"])).toEqual([expect.stringContaining("boundaries: other is not model-fault or ")])
    expect(edited(["stop-unseen"])).toEqual(expect.arrayContaining([expect.stringContaining("boundaries: stop-unseen without model-fault")]))
  })
})

/* The kinds are the keys of the two tables, whose types are the ones of the report: a new kind has to have words to compile. */
describe("whatever the report file says of a theorem is on the screen", () => {
  const first = (): Theorem => report.theorems[0]!
  const rowWith = (over: Partial<Theorem>, register: Document["assumptions"] = []): string => {
    const name = first().name
    const doc = { ...report, assumptions: [...report.assumptions, ...register], theorems: [{ ...first(), ...over }] }
    return summary({ ...doc, declarations: [] }, false).find((l) => l.startsWith(`    ${name}: `))!
  }
  it.each(Object.keys(BOUNDARY_WORDS) as TheoremBoundary[])("the boundary %s", (b) => {
    expect(BOUNDARY_WORDS[b].length).toBeGreaterThan(20)
    expect(rowWith({ boundaries: [b] })).toContain(` · ${BOUNDARY_WORDS[b]}`)
    expect(rowWith({ boundaries: [] })).not.toContain(BOUNDARY_WORDS[b])
  })
  it.each(Object.keys(ASSUMPTION_WORDS) as AssumptionKind[])("the assumption %s", (kind) => {
    const register = [{ id: "x:1", kind }, { id: "x:2", kind }]
    expect(ASSUMPTION_WORDS[kind].length).toBeGreaterThan(20)
    expect(rowWith({ assumptions: ["x:1", "x:2"] }, register)).toContain(`rests on x:1 x:2 (${ASSUMPTION_WORDS[kind]})`)
  })
  // The four families of `realm-reliance` assume different things, and a type predicate is no `as` (T-P6-716).
  it.each([
    ["a:realm.5.f.1", "realm-reliance", "full stack"],
    ["a:realm.6.f.1", "realm-reliance", "plain data"],
    ["a:realm.7.f.1", "realm-reliance", "`Date`"],
    ["a:realm.8.f.1", "realm-reliance", "time zone"],
    ["a:predicate.1", "cast", "type predicate"],
  ] as const)("%s has the words of its family, and an entry of another family beside it has its own", (id, kind, words) => {
    const others = [{ id: "a:realm.6.g.2", kind: "realm-reliance" }, { id: "a:cast.7", kind: "cast" }] as const
    const row = rowWith({ assumptions: [id, ...others.map((o) => o.id)] }, [{ id, kind }, ...others])
    const said = new Map([...row.matchAll(/((?:a:\S+ )+)\(([^·]*?)\)(?=,? |$)/g)].flatMap((m) => m[1]!.trim().split(" ").map((a) => [a, m[2]!] as const)))
    expect(said.get(id)).toContain(words)
    expect(said.get("a:realm.6.g.2")).toContain("plain data")
    expect(said.get("a:cast.7")).toBe(ASSUMPTION_WORDS.cast)
  })
  it("each family of a kind that several located realms share has words of its own", () => {
    const shared = ASSUMPTION_FAMILIES.filter((family) => family.kinds.includes("realm-reliance"))
    expect(shared).toHaveLength(4)
    expect(new Set(shared.map((family) => family.words ?? "")).size).toBe(4)
    expect(shared.filter((family) => family.words === undefined)).toEqual([])
  })
  // T-P6-848: ten assumptions had the words of the first and the fourth, so the full stack and the greatest sizes were on no screen.
  it("each realm assumption has words of its own, and each family of them has some", () => {
    const wordsOf = (id: string): string => /^a:\S+ \((.*)\)$/.exec(assumptionsText([id], new Map([[id, "realm"]])))![1]!
    // Those of the recorded report: a module carries each of them.
    const { assumptions } = JSON.parse(readFileSync(new URL("../../../.reports/tsl/verify/report.json", import.meta.url), "utf8")) as { assumptions: readonly { id: string }[] }
    const ids = assumptions.map(({ id }) => id).filter((id) => /^a:realm\.\d+$/.test(id))
    expect(ids.length).toBeGreaterThan(9)
    const realms = ids.map(wordsOf)
    expect(new Set([...realms, ASSUMPTION_WORDS.realm]).size).toBe(ids.length + 1)
    expect(wordsOf("a:realm.5")).toContain("stack")
    expect(wordsOf("a:realm.9")).toContain("greatest size")
    expect(ASSUMPTION_FAMILIES.filter((family) => family.kinds.includes("realm") && family.words === undefined)).toEqual([])
  })
  it("two families have the same words only where one is the other, located", () => {
    const own = ASSUMPTION_FAMILIES.flatMap(({ name, words }) => (words === undefined ? [] : [{ name, words }]))
    const words = [...own.map((each) => each.words), ...Object.values(BOUNDARY_WORDS), ...Object.entries(ASSUMPTION_WORDS).filter(([k]) => k !== "exact").map(([, w]) => w)]
    const twice = [...new Set(words.filter((each, i) => words.indexOf(each) !== i))].map((each) => own.filter(({ words }) => words === each).map(({ name }) => name))
    expect(twice.sort()).toEqual([["realm.4", "await"], ["realm.7", "realm.7, located"], ["realm.8", "realm.8, located"]])
  })
  it("the kinds of the committed report of the corpus are among them", () => {
    const doc = JSON.parse(readFileSync(join(REPO, ".reports/tsl/verify/report.json"), "utf8")) as Document
    expect(doc.assumptions.map((a) => a.kind).filter((k) => !Object.hasOwn(ASSUMPTION_WORDS, k))).toEqual([])
    expect(doc.theorems.flatMap((t) => t.boundaries).filter((b) => !Object.hasOwn(BOUNDARY_WORDS, b))).toEqual([])
  })
})
