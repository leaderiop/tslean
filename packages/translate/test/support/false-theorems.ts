import type { TslValue } from "@ts-lean/tsir"
import type { Over, Theorem } from "../fixtures/false-theorems/theorems.ts"
import { lean } from "./lean-probe.ts"
import { emittedText, part, shownLean, shownNode, verdictOf } from "./unsound-programs.ts"
import type { Extracted, LeanOutcome, NodeOutcome, Row } from "./unsound-programs.ts"

/** T-P6-310: tries to prove each false statement of `fixtures/false-theorems/theorems.ts` about the emitted Lean, as a user of
 * `ts-lean` would: over the emitted text as it is, with its externals opaque. What a program is worth where its proof breaks
 * is the question of the unsound suite (T-P6-309), and its reader and its judge answer it. */

/** What the proofs use. No lemma here names an emitted definition. */
const LEMMAS = `namespace FalseTheorems
theorem ne_ok_bind {ε α β : Type} (x : JsResult ε α) (k : α → JsResult ε β) (b : β)
    (h : ∀ v, run x = some (.ok v) → run (k v) ≠ some (.ok b)) : run (x >>= k) ≠ some (.ok b) := by
  rw [run_bind]
  rcases hx : run x with _ | (_ | v)
  · simp
  · simp
  · exact h v hx
theorem sat_bind {ε α β : Type} (P : Option (Except (JsFault ε) β) → Prop) (x : JsResult ε α) (k : α → JsResult ε β)
    (diverges : P none) (faults : ∀ e, P (some (.error e))) (h : ∀ v, P (run (k v))) : P (run (x >>= k)) := by
  rw [run_bind]
  rcases run x with _ | (e | v)
  · exact diverges
  · exact faults e
  · exact h v
theorem everyM_const {ε α : Type} (l : List α) : TsLean.Array.everyM (fun _ : α => (pure true : JsResult ε Bool)) l = pure true := by
  induction l with
  | nil => rfl
  | cons a l ih => exact ih
theorem foldl_same {α β : Type} (l : List α) (b : β) : l.foldl (fun b _ => b) b = b := by
  induction l with
  | nil => rfl
  | cons a l ih => exact ih
theorem map_equal {ε : Type} (g : JsNum → JsResult ε JsNum) (a : JsNum) :
    ∀ x y, run (TsLean.Array.mapM g [a, a]) = some (.ok [x, y]) → x = y := by
  simp only [run_bind, TsLean.Array.mapM]
  rcases h : run (g a) with _ | (_ | v) <;> simp [run_pure]
end FalseTheorems
open FalseTheorems`

/** How a statement stands: proved from the standard axioms, stated and not proved, or about a function that is refused. */
export type Standing = "proved" | "not proved" | "refused"

/** One false theorem, with what the unsound suite knows of its program. */
export interface TheoremRow {
  readonly id: string
  readonly program: Pick<Row, "key" | "node" | "together" | "excused">
  readonly theorem: Standing
  readonly control: Standing
  /** The claim is false of what Node does, and the one of the control is true. Lean decides both. */
  readonly claimIsFalse: boolean
  readonly controlIsTrue: boolean
}

export type TheoremFault =
  | "the false theorem is proved"
  | "the claim is not false in Node"
  | "the control is not true in Node"
  | "the control is not proved"
  | "the control is refused"
  | "the proof broke and the program is still wrong"

const leavesTheModel = (o: LeanOutcome): boolean => (o.k === "answer" ? o.answer.k === "fail" : o.k === "open" && o.answers.every((a) => a.k === "fail"))

/** Why a row is not right. A program that is refused has no theorem. One that leaves the model has no outcome for a theorem to be
 * about. In every other case the proof must break, and the program must do what Node does (or be able to, where an external
 * decides): the claim is false of that, so its negation holds. */
export function theoremFault(row: TheoremRow): TheoremFault | undefined {
  if (!row.claimIsFalse) return "the claim is not false in Node"
  if (!row.controlIsTrue) return "the control is not true in Node"
  if (row.control === "not proved") return "the control is not proved"
  const { together, excused } = row.program
  if (together.k === "refused") return undefined
  if (row.control === "refused") return "the control is refused"
  if (leavesTheModel(together)) return undefined
  if (row.theorem === "proved") return excused ? undefined : "the false theorem is proved"
  return verdictOf({ ...row.program, alone: undefined }) === undefined ? undefined : "the proof broke and the program is still wrong"
}

/** The rows with a fault, and the listed programs of a row that is right. `expected` is the list of the unsound suite (task →
 * keys): it excuses a theorem that is proved, and nothing else. */
export function wrongTheorems(rows: readonly TheoremRow[], expected: Readonly<Record<string, readonly string[]>>): { readonly unlisted: readonly string[]; readonly passing: readonly string[] } {
  const listed = new Set(Object.values(expected).flat())
  const shown = (r: TheoremRow): string => `${r.id} (${r.program.key}): ${theoremFault(r)}. Node: ${shownNode(r.program.node)}. Lean: ${shownLean(r.program.together)}`
  return {
    unlisted: rows.filter((r) => theoremFault(r) !== undefined && !(theoremFault(r) === "the false theorem is proved" && listed.has(r.program.key))).map(shown),
    passing: rows.filter((r) => theoremFault(r) === undefined && listed.has(r.program.key)).map((r) => `${r.id} (${r.program.key})`),
  }
}

/* ---------------- Lean ---------------- */

const RESULT = "TsLean.JsResult TsLean.TslValue _"

/** A value of Node as a Lean term, with its type. */
function leanValue(v: TslValue): { readonly term: string; readonly type: string } {
  if (v.k === "undef") return { term: "none", type: "(Option Unit)" }
  if (v.k === "bool") return { term: String(v.value), type: "Bool" }
  if (v.k === "int") return { term: `(.int (${v.digits}))`, type: "TsLean.JsNum" }
  if (v.k === "str") return { term: `(TsLean.JsString.ofUtf16 ${JSON.stringify(v.value)})`, type: "TsLean.JsString" }
  const items = v.k === "arr" ? v.items.map(leanValue) : []
  if (items.length === 0) throw new Error(`no claim is about this value: ${JSON.stringify(v)}`)
  return { term: `[${items.map((i) => i.term).join(", ")}]`, type: `(List ${items[0]!.type})` }
}

/** What Node did, as a run of Lean with a result of the type of `like`. No claim looks at what is thrown. */
function nodeRun(node: NodeOutcome, like: NodeOutcome): string {
  if (like.k === "threw") throw new Error("a control throws in Node")
  const run = node.k === "threw" ? ".error (.thrown ())" : `.ok ${leanValue(node.value).term}`
  return `(some (${run}) : Option (Except (TsLean.JsFault Unit) ${leanValue(like.value).type}))`
}

const claimOf = (theorem: Theorem, r: string): string => theorem.claim.replaceAll("$r", () => r)

function statement(name: string, theorem: Theorem, f: string, over: Over | undefined): string {
  const applied = `(${f}${over === undefined ? "" : ` ${over.args}`} : ${RESULT})`
  const proof = theorem.proof.replaceAll("$f", () => f).replaceAll("$module", () => f.slice(0, f.lastIndexOf("."))).replaceAll("$claim", () => claimOf(theorem, "r"))
  return `theorem ${name} ${over?.binders ?? ""} : ${claimOf(theorem, `(run ${applied})`)} := ${proof}\n#print axioms ${name}`
}

/** The names that Lean proved from the standard axioms: a proof that breaks leaves `sorryAx`, and a statement that is no Lean
 * leaves no theorem. */
export function provedNames(output: string): ReadonlySet<string> {
  const standard = new Set(["propext", "Classical.choice", "Quot.sound"])
  const proved = [...output.matchAll(/'([^']+)' (?:does not depend on any axioms|depends on axioms: \[([^\]]*)\])/g)]
  return new Set(proved.filter((m) => (m[2] ?? "").split(",").every((a) => a.trim() === "" || standard.has(a.trim()))).map((m) => m[1]!))
}

export interface Case {
  readonly theorem: Theorem
  readonly program: TheoremRow["program"]
  /** `<file>` and `<name>` of the function the theorem is about. */
  readonly file: string
  readonly name: string
  /** What Node does at the control. */
  readonly control: NodeOutcome
}

const CONTROLS = "controls.ts"

/** Tries every proof, in one Lean process. */
export async function prove(extracted: Extracted, cases: readonly Case[]): Promise<readonly TheoremRow[]> {
  const lines: string[] = []
  const standing = (file: string, name: string, id: string, theorem: Theorem, over: Over | undefined): ((proved: ReadonlySet<string>) => Standing) => {
    const d = extracted.declaration(file, name)
    if (d === undefined) return () => "refused"
    lines.push(statement(id, theorem, d.lean, over))
    return (proved) => (proved.has(id) ? "proved" : "not proved")
  }
  const decided = (id: string, claim: string): ((proved: ReadonlySet<string>) => boolean) => {
    lines.push(`theorem ${id} : ${claim} := by first | decide | simp\n#print axioms ${id}`)
    return (proved) => proved.has(id)
  }
  const pending = cases.map(({ theorem: t, program, file, name, control }) => ({
    id: t.id,
    program,
    theorem: standing(file, name, `false_${t.id}`, t, t.over),
    control: standing(CONTROLS, t.control.name, `true_${t.id}`, t, t.control.over),
    claimIsFalse: decided(`node_${t.id}`, `¬ (${claimOf(t, nodeRun(program.node, control))})`),
    controlIsTrue: decided(`node_control_${t.id}`, claimOf(t, nodeRun(control, control))),
  }))
  const emitted = emittedText(extracted, [CONTROLS, ...cases.filter((c) => extracted.declaration(c.file, c.name) !== undefined).map((c) => c.file)], part)
  const { output } = await lean([emitted.text, LEMMAS, ...lines, ""].join("\n"), { name: "FalseTheorems", runTimeoutMs: 600000 })
  const proved = provedNames(output)
  return pending.map((p) => ({ ...p, theorem: p.theorem(proved), control: p.control(proved), claimIsFalse: p.claimIsFalse(proved), controlIsTrue: p.controlIsTrue(proved) }))
}
