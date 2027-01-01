import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import { FUNCTION_INPUT_CLAUSES, MERGED_VALUES, type MergedValue } from "@ts-lean/tsir"
import { validateReport } from "../src/commands/verify.ts"
import { functionInputsText, mergedLines } from "../src/theorem-words.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-694: an accepted program can hand two values that the model holds as one to a function from outside, which tells them apart.
 * Lean proves that it cannot. So each such pair is named in the assumption of the call (`MERGED_VALUES`), and each row here has both
 * halves: Node answers `false`, and Lean proves that the answer is never `false`. The pairs of `APART` are two values in Lean too. */

removeScratch()

interface Pair {
  readonly type: string
  readonly one: string
  readonly two: string
}

/** What the parameters of a row are beside the function: in TypeScript, as arguments in Node, and as binders and arguments in Lean. */
interface Given {
  readonly params: string
  readonly node: readonly unknown[]
  readonly binders: string
  readonly lean: string
}
const RECORD: Omit<Given, "node"> = { params: "x: One, ", binders: "(x : Record_One) ", lean: "x " }

/** The program of a row calls `f` with `one` and with `two`; `f` answers with what `tells` says of its arguments. `param`: how the type of `f` writes its parameter. `same`: the proof that `two` is `one`,
 * where Lean does not see it by itself. */
type Row = Pair & { readonly tells: (...given: never[]) => boolean; readonly param?: string; readonly given?: Given; readonly same?: string; readonly entry?: MergedValue }
const MERGED: Readonly<Record<MergedValue, Row>> = {
  keyOrder: { type: "Two", one: "{ a: 1, b: 2 }", two: "{ b: 2, a: 1 }", tells: (v) => Object.keys(v)[0] === "a" },
  undefinedKey: { type: "Opt", one: "{ a: undefined }", two: "{}", tells: (v) => "a" in (v as object) },
  furtherKey: { type: "One", one: "wide", two: "{ a: 1 }", tells: (v) => "c" in (v as object) },
  definedAs: { type: "One", one: "x", two: "{ a: x.a }", tells: (v) => Object.keys(v).length === 0, given: { ...RECORD, node: [Object.defineProperty({}, "a", { value: 1 })] } },
  frozen: { type: "One", one: "x", two: "{ a: x.a }", tells: (v) => Object.isFrozen(v), given: { ...RECORD, node: [Object.freeze({ a: 1 })] } },
  madeBy: { type: "One", one: "made()", two: "{ a: 1 }", tells: (v) => (v as object).constructor !== Object },
  objectIdentity: { type: "readonly number[]", one: "list", two: "[1]", tells: first() },
  functionIdentity: { type: "F", one: "inc", two: "same", tells: first() },
  functionText: { type: "F", one: "inc", two: "same", tells: (v) => String(v).includes("n + 1") },
  functionName: { type: "F", one: "inc", two: "same", tells: (v) => (v as () => void).name === "inc" },
  functionLength: { type: "F", one: "always", two: "asked", tells: (v) => (v as () => void).length === 0 },
  functionCalls: { type: "H", one: "once", two: "twice", tells: (v) => counted((count) => (v as (k: () => number) => unknown)(() => (count(), 1))) === 1, same: "A.twice (ε := Empty) = A.once := by\n  funext k\n  unfold A.twice A.once\n  rcases h : k (.int 1) with _ | (_ | v) <;> simp_all <;> rfl" },
  functionReads: { type: "R", one: "read", two: "reread", tells: (v) => counted((count) => (v as (o: object) => unknown)({ get a() { return count(), 1 } })) === 1 },
  missingArgument: { type: "number | undefined", param: "v?: number", one: "", two: "undefined", tells: (...given) => given.length === 0 },
  hole: { type: "Holes", one: "xs", two: "[...xs]", tells: (v) => !(0 in (v as object)), given: { params: "xs: Holes, ", node: [new Array(1)], binders: "(xs : List (Option JsNum)) ", lean: "xs " } },
  unknownOther: { type: "unknown", one: "u", two: "v", tells: (v) => v === 1n, given: { params: "u: unknown, v: unknown, ", node: [1n, 2n], binders: "", lean: "(.other .bigint) (.other .bigint) " } },
}

/** Further rows, each of the `entry` that names it. */
const FURTHER: Readonly<Record<string, Row & { readonly entry: MergedValue }>> = {
  orderOfReads: {
    entry: "functionReads",
    type: "RR",
    one: "ab",
    two: "ba",
    tells: (v) => {
      const order: string[] = []
      ;(v as (o: object) => unknown)({ get a() { return order.push("a"), 1 }, get b() { return order.push("b"), 2 } })
      return order.join() === "a,b"
    },
  },
}

/** How often `run` calls what it gets. */
function counted(run: (count: () => void) => unknown): number {
  let n = 0
  run(() => void n++)
  return n
}

/** Is it the value of the first call? */
function first(): (x: unknown) => boolean {
  const seen: unknown[] = []
  return (x) => (seen.length === 0 && seen.push(x), seen[0] === x)
}

/** `equates`: the type can hold values of `MERGED_VALUES`, so what "equal" means is said of a claim about two of them. */
const APART: Readonly<Record<string, Pair & { readonly equates: boolean }>> = {
  fractions: { type: "number", one: "0.1", two: "0.2", equates: false },
  zeros: { type: "number", one: "0", two: "-0", equates: false },
  nil: { type: "number | null | undefined", one: "null", two: "undefined", equates: false },
  nil_field: { type: "Nil", one: "{ a: null }", two: "{ a: undefined }", equates: true },
  unknown_nil: { type: "unknown", one: "null", two: "undefined", equates: true },
  tag: { type: "Tagged", one: '{ kind: "a", n: 1 }', two: '{ kind: "b", n: 1 }', equates: true },
  order_of_a_map: { type: "ReadonlyMap<string, number>", one: 'new Map([["a", 1], ["b", 2]])', two: 'new Map([["b", 2], ["a", 1]])', equates: true },
  order_of_a_set: { type: "ReadonlySet<string>", one: 'new Set(["a", "b"])', two: 'new Set(["b", "a"])', equates: true },
  order_of_a_dictionary: { type: "Readonly<Record<string, number>>", one: "{ a: 1, b: 2 }", two: "{ b: 2, a: 1 }", equates: true },
  half_a_pair: { type: "string", one: '"\\uD800"', two: '"\\uD801"', equates: false },
}

/** What a statement says is equal, and whether that can hold values of `MERGED_VALUES`. */
const STATED: Readonly<Record<string, readonly [lean: string, equates: boolean]>> = {
  result: ["(n : JsNum) : (pure n : JsResult One JsNum) = pure n := rfl", false],
  result_with_an_error: ["(r : JsResult One JsNum) : r = r := rfl", true],
  result_that_throws_nothing: ["{ε : Type} (r : JsResult ε JsNum) : r = r := rfl", false],
  result_of_a_run: ["(r : JsResult One JsNum) (h : r.run = some (.ok .nan)) : r.run ≠ none := by rw [h]; simp", false],
  a_list: ["(xs : List JsNum) : xs = xs := rfl", true],
  length_of_a_list: ["(xs : List JsNum) : xs.length = xs.length := rfl", false],
  two_lists_compared: ["(xs : List JsNum) : (xs == xs) = (xs == xs) := rfl", true],
  a_function: ["(f : JsNum → JsNum) : f = f := rfl", true],
  a_type_that_is_given: ["{α : Type} (x : α) : x = x := rfl", true],
  below_a_quantifier: [": ∀ n : Nat, ∃ xs : List Nat, xs = [n] := fun n => ⟨[n], rfl⟩", true],
  behind_a_definition: ["(xs : List JsNum) : Same xs := rfl", true],
  in_a_condition: ["(xs : List JsNum) (_ : xs = []) : (1 : Nat) = 1 := rfl", true],
  run_that_throws_nothing: ["{ε : Type} (r : JsResult ε JsNum) : r.run = r.run := rfl", false],
  a_choice_of_names: ["(c : Colour) : c = c := rfl", false],
  an_error_beside_a_list: ["(r : Except JsNum (List JsNum)) (_ : r = .error .nan) : (1 : Nat) = 1 := rfl", false],
  a_number_beside_an_error: ["(r : Except One JsNum) (_ : r = .ok .nan) : (1 : Nat) = 1 := rfl", false],
  two_lists_that_differ: ["(xs ys : List JsNum) (_ : xs ≠ ys) : (1 : Nat) = 1 := rfl", true],
  two_lists_of_any_type: ["(xs ys : List JsNum) (_ : HEq xs ys) : (1 : Nat) = 1 := rfl", true],
  in_a_let: ["(xs ys : List JsNum) (_ : let zs := xs; zs = ys) : 0 ≤ 1 := Nat.zero_le _", true],
  below_a_function: ["(l : List (List JsNum)) (xs : List JsNum) : 0 ≤ (l.filter fun ys => ys == xs).length := Nat.zero_le _", true],
  behind_an_inductive_definition: ["(xs : List JsNum) (_ : SameList xs) : (1 : Nat) = 1 := rfl", true],
  two_lists_unequal_by_test: ["(xs ys : List JsNum) (_ : (xs != ys) = true) : (1 : Nat) = 1 := rfl", true],
  two_numbers_unequal_by_test: ["(x y : JsNum) (_ : x != y) : 0 ≤ 1 := Nat.zero_le _", false],
  handed_on_with_one_side: ["(P : (List JsNum → Prop) → Prop) (xs : List JsNum) (_ : P (Eq xs)) : 0 ≤ xs.length := Nat.zero_le _", true],
  handed_on_with_no_side: ["(P : (List JsNum → List JsNum → Prop) → Prop) (_ : P Ne) : 0 ≤ 1 := Nat.zero_le _", true],
  test_handed_on: ["(xs : List JsNum) (l : List (List JsNum)) : 0 ≤ (l.filter (BEq.beq xs)).length := Nat.zero_le _", true],
  unequal_test_handed_on: ["(xs : List JsNum) (l : List (List JsNum)) : 0 ≤ (l.filter (bne xs)).length := Nat.zero_le _", true],
  of_any_type_handed_on: ["(P : (∀ β : Type, β → Prop) → Prop) (xs : List JsNum) (_ : P (@HEq _ xs)) : 0 ≤ 1 := Nat.zero_le _", true],
  a_list_and_a_number: ["(xs : List JsNum) (n : JsNum) (_ : HEq xs n) : 0 ≤ 1 := Nat.zero_le _", false],
  numbers_handed_on: ["(P : (JsNum → Prop) → Prop) (x : JsNum) (_ : P (Eq x)) : 0 ≤ 1 := Nat.zero_le _", false],
  decided: ["(xs ys : List JsNum) (_ : decide (xs = ys) = true) : 0 ≤ xs.length := Nat.zero_le _", true],
  // A relation or a function of Lean that compares what it is given (EL-COMP-013 §3, T-P6-848).
  member: ["(xs ys : List JsNum) (_ : xs ∈ [ys]) : 0 ≤ xs.length := Nat.zero_le _", true],
  injective: ["(f : List JsNum → JsNum) (_ : Function.Injective f) : 0 ≤ 1 := Nat.zero_le _", true],
  no_equality: ["(xs : List Nat) : 0 ≤ xs.length := Nat.zero_le _", false],
}

/** Programs whose function is assumed to do more than to answer equally, or something else (T-P6-110, T-P6-303): what the row says of it. */
const EQUALLY = "answer equal calls equally and tell apart nothing that the model holds as one"
const DUTIES: Readonly<Record<string, string>> = {
  handed: `${EQUALLY}, and write nothing it is handed and keep none of it`,
  given: "read no argument past those its type shows",
  // The list itself is the third argument.
  mapped: `${EQUALLY}, and write nothing it is handed and keep none of it, and read no argument past those its type shows`,
}

const merged: ReadonlyArray<readonly [string, Row]> = [...Object.entries(MERGED), ...Object.entries(FURTHER)]
const apart = Object.entries(APART)
const TS = `export interface One { readonly a: number }
export interface Two { readonly a: number; readonly b: number }
export interface Opt { readonly a?: number | undefined }
export interface Nil { readonly a: number | null | undefined }
export type Tagged = { readonly kind: "a"; readonly n: number } | { readonly kind: "b"; readonly n: number }
export type F = (n: number) => number
export type H = (k: F) => number
export type R = (o: One) => number
export type RR = (o: Two) => number
export type Holes = readonly (number | undefined)[]
export class Made { readonly a: number; constructor(a: number) { this.a = a } }
const wide = { a: 1, c: 3 }
const list: readonly number[] = [1]
const inc: F = (n) => n + 1
const same: F = (m) => m + 1
const always: F = () => 1
const asked: F = (_n) => 1
const once: H = (k) => k(1)
const twice: H = (k) => { const _first = k(1); return k(1) }
const read: R = (o) => o.a
const reread: R = (o) => { const _first = o.a; return o.a }
const ab: RR = (o) => { const a = o.a; const b = o.b; return a + b }
const ba: RR = (o) => { const b = o.b; const a = o.a; return a + b }
function made(): One { return new Made(1) }
export const handed = (f: (xs: number[]) => number, xs: number[]): number => f(xs)
export const given = (f: (a: number) => number): ((a: number, b: number) => number) => { const more: (a: number, b: number) => number = f; return more }
export const mapped = (f: (a: number) => number, xs: readonly number[]): number[] => xs.map(f)
${merged.map(([name, p]) => `export function ${name}(${p.given?.params ?? ""}f: (${p.param ?? `v: ${p.type}`}) => number): boolean { return f(${p.one}) === f(${p.two}) }`).join("\n")}
${apart.map(([name, p]) => `export const ${name}1 = (): ${p.type} => (${p.one})\nexport const ${name}2 = (): ${p.type} => (${p.two})`).join("\n")}
`

const PROOFS = `import TsLeanProject
open TsLean TsLeanProject TsLeanProject.A
namespace HidProofs
structure One where
  a : JsNum
def Same (xs : List JsNum) : Prop := xs = xs
inductive Colour where
  | red
  | blue
inductive SameList : List JsNum → Prop where
  | intro (xs ys : List JsNum) : xs = ys → SameList xs
${Object.entries(STATED).map(([name, [lean]]) => `theorem stated_${name} ${lean}`).join("\n")}
theorem eq_self {ε : Type} (v : JsNum) (h : v ≠ .nan) : (JsNum.strictEq v v : JsResult ε Bool).run ≠ some (.ok false) := by
  cases v <;> first | exact absurd rfl h | (intro h; simp [JsNum.strictEq, failModel] at h; try cases h)
theorem twice {ε : Type} (x : JsResult ε JsNum) (hx : x.run ≠ some (.ok .nan)) :
    (x >>= fun a => x >>= fun b => JsNum.strictEq a b : JsResult ε Bool).run ≠ some (.ok false) := by
  rcases x with _ | (_ | v)
  · intro h; cases h
  · intro h; cases h
  · exact eq_self v fun e => hx (by rw [e]; rfl)
${merged.map(([name, p]) => `${p.same === undefined ? "" : `theorem ${name}_same : ${p.same}\n`}theorem ${name} ${p.given?.binders ?? ""}(f) (h : ∀ v, (f v).run ≠ some (.ok .nan)) : (A.${name} (ε := Empty) ${p.given?.lean ?? ""}f).run ≠ some (.ok false) := ${p.same === undefined ? "" : `by\n  unfold A.${name}\n  rw [${name}_same]\n  exact `}twice (f _) (h _)`).join("\n")}
${apart.map(([name]) => `theorem ${name} : A.${name}1 (ε := Empty) ≠ A.${name}2 := by intro h; cases h`).join("\n")}
${Object.keys(DUTIES).map((name) => `theorem duty_${name} : A.${name} (ε := Empty) = A.${name} := rfl`).join("\n")}
end HidProofs
`

let report: Report
let printed = ""
let node: Readonly<Record<string, (...given: readonly unknown[]) => boolean>>
beforeAll(async () => {
  const dir = tempDir("tsl-merged-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  writeFileSync(join(proofDir, "HidProofs.lean"), PROOFS)
  const project = tsProject({ "a.ts": TS })
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = jsonFrom<Report>(run, out)
  node = await import(pathToFileURL(join(project, "a.ts")).href)
}, 600000)

/** The row of a theorem on the screen. */
const rowOf = (name: string): string | undefined => printed.split("\n").find((line) => line.startsWith(`    HidProofs.${name}: `))
const GIVEN = `must ${EQUALLY}`

const theorem = (name: string) => report.theorems.find((t) => t.name === `HidProofs.${name}`)

/** The text of each entry, as the screen reads it. */
const texts = (): ReadonlyMap<string, string> => new Map(report.assumptions.map((a) => [a.id, (a as unknown as { readonly statement: string }).statement]))

describe("values that the model holds as one", () => {
  it.each(merged)("%s: Node tells them apart, Lean proves that nobody can, and the assumption of the call names them", (name, pair) => {
    expect(node[name]!(...(pair.given?.node ?? []), (...given: never[]) => (pair.tells(...given) ? 1 : 0))).toBe(false)
    expect(theorem(name)?.status, printed.slice(0, 3000)).toBe("PROVEN")
    const assumed = report.assumptions.filter((a) => a.id.startsWith(`a:function-input.${name}.`))
    expect(assumed).toHaveLength(2)
    for (const a of assumed) {
      expect(theorem(name)!.assumptions).toContain(a.id)
      expect(JSON.stringify(a)).toContain(MERGED_VALUES[pair.entry ?? (name as MergedValue)])
    }
  })
  it.each(merged)("%s: the row names the function that is given, and the screen has the words", (name, pair) => {
    // Beside its own, `functionCalls` rests on what the two functions that it hands over are given.
    expect(rowOf(name)).toContain(` · \`f\` of ${name}${name === "functionCalls" ? ", `k` of once, `k` of twice" : ""} ${GIVEN}`)
    const lists = printed.split("\n").filter((line) => line.startsWith("verify: the model holds as one: "))
    expect(lists).toHaveLength(1)
    expect(lists[0]).toContain(MERGED_VALUES[pair.entry ?? (name as MergedValue)])
  })
  it.each(Object.entries(DUTIES))("%s: the row says all that the entries assume of the function, and no more", (name, must) => {
    expect(rowOf(`duty_${name}`)!.split(" · ").filter((part) => part.includes(" must "))).toEqual([`\`f\` of ${name} must ${must}`])
  })
  it("the line about the functions names what breaks a claim, of the entries that there are", () => {
    const of = (...names: readonly string[]): readonly string[] => mergedLines("verify", report.theorems.filter((t) => names.includes(t.name)).map((t) => ({ ...t, equates: false })), texts())
    const start = "theorems rest on a function that code outside the program gives, and the row of each says what of it: they say nothing of one that"
    expect(of("HidProofs.duty_given")).toEqual([`verify: 1 of 1 ${start} reads an argument past those its type shows`])
    expect(of("HidProofs.duty_given", "HidProofs.duty_handed")).toEqual([
      `verify: 2 of 2 ${start} answers equal calls differently, or tells apart what the model holds as one, or that writes or keeps what it is handed, or that reads an argument past those its type shows`,
      expect.stringContaining("the model holds as one: "),
    ])
  })
  it("the screen names the theorems that say that two such values are equal, and no other", () => {
    const line = printed.split("\n").find((text) => text.includes(" theorems speak of equal values that can hold "))!
    const named = line.slice(line.lastIndexOf(": ") + 2).split(", ")
    expect(named.sort()).toEqual(report.theorems.filter((t) => t.equates).map((t) => t.name).sort())
  })
  it.each(Object.entries(STATED))("%s: whether the statement says that two such values are equal", (name, [, equates]) => {
    expect(theorem(`stated_${name}`)?.equates).toBe(equates)
  })
  it("a claim of equal values alone has no line about a function that is given, and a report without the answer is refused", () => {
    const lines = mergedLines("verify", report.theorems.filter((t) => t.name === "HidProofs.stated_a_list"), texts())
    expect(lines).toEqual([expect.stringContaining("1 of 1 theorems speak of equal values"), expect.stringContaining("the model holds as one: ")])
    // One that is given a function has the line about it, and this one says nothing of equal values.
    const given = mergedLines("verify", report.theorems.filter((t) => t.name === "HidProofs.keyOrder"), texts())
    expect(given).toEqual([expect.stringContaining("1 of 1 theorems rest on a function that code outside the program gives"), expect.stringContaining("the model holds as one: ")])
    const [first, ...rest] = report.theorems
    expect(validateReport({ ...report, theorems: [{ ...first!, equates: "no" }, ...rest] })).toEqual(["report.theorems[0].equates: not a boolean"])
  })
  it("a claim with no such value and no such function has no line and nothing in its row", () => {
    expect(mergedLines("verify", report.theorems.filter((t) => t.name === "HidProofs.zeros"), texts())).toEqual([])
    expect(rowOf("zeros")).toBeDefined()
    expect(rowOf("zeros")).not.toContain(GIVEN)
  })
  it("a call without a name, and an id that two modules have", () => {
    const note = "function input (EL-COMP-013 §3, ASSUMED): the function value", answers = FUNCTION_INPUT_CLAUSES.answers
    const statements = new Map([["a:function-input.g.1@a.ts", `${note} \`f\`, whose body … ${answers}`], ["a:function-input.g.2@a.ts", `${note}, which \`xs.map\` calls … ${answers}`]])
    expect(functionInputsText([...statements.keys()], statements)).toBe(` · \`f\` of g, a function of g ${GIVEN}`)
  })
  it("one function with two entries has the duties of both, and another one beside it only its own", () => {
    const note = "function input (EL-COMP-013 §3, ASSUMED): the function value", { answers, writes, reads } = FUNCTION_INPUT_CLAUSES
    const statements = new Map([["a:function-input.g.1", `${note} \`f\`, whose body … ${answers}`], ["a:function-input.g.2", `${note} \`f\` whose body … ${reads}`], ["a:function-input.g.3", `${note} \`h\`, whose body … ${answers}; … ${writes}`]])
    expect(functionInputsText([...statements.keys()], statements)).toBe(` · \`f\` of g must ${EQUALLY}, and read no argument past those its type shows · \`h\` of g must ${EQUALLY}, and write nothing it is handed and keep none of it`)
  })
  it("each has words of its own", () => {
    expect(new Set(Object.values(MERGED_VALUES)).size).toBe(Object.keys(MERGED).length)
  })
  it.each(apart)("%s: two values in Lean too", (name, { equates }) => {
    expect(theorem(name)?.status, printed.slice(0, 3000)).toBe("PROVEN")
    expect(theorem(name)?.equates).toBe(equates)
  })
})
