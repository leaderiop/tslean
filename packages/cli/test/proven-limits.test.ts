import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { CALLERS_ID, callerInputs } from "../src/caller-inputs.ts"
import { validateReport } from "../src/commands/verify.ts"
import { comparisonProblems, comparisonText, comparisonsOf } from "../src/node-comparison.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"

/* T-P6-469: what a PROVEN does not cover, and where the report says so. Every theorem below is true in Lean and PROVEN. One
 * `verify --project` run answers all the rows. */

removeScratch()

const TS = `export interface User { readonly name: string; readonly blocked: boolean }
export function mayEnter(user: User): boolean {
  return user.blocked === false
}
export function add(a: number, b: number): number {
  return a + b
}
export class Gate {
  readonly open: boolean
  constructor(open: boolean) { this.open = open }
  closed(): boolean { return this.open === false }
  same(self: Gate): boolean { return this.open === self.open }
  get shut(): boolean { return this.open === false }
  static opened(self: Gate): boolean { return self.open }
}
export class WideGate extends Gate {}
export function itself(self: Gate): boolean {
  return self.open
}
export function asked(ask: (n: number) => boolean): boolean {
  return ask(1) === false
}
function inner(user: User): boolean {
  return mayEnter(user)
}
export function outer(user: User): boolean {
  return inner(user)
}
export function anything(x: unknown): boolean {
  return x === null
}
export function some(x: unknown, n: number): boolean {
  return x === null
}
export function nothing(): boolean {
  return mayEnter({ name: "", blocked: false })
}
export const table: { readonly enter: (user: User) => boolean } = { enter: mayEnter }
export const limit: number = 3
`

/** The theorem, and what its statement uses and does not show. */
const ROWS: Readonly<Record<string, { readonly lean: string; readonly hides: readonly (readonly [string, string | null])[] }>> = {
  mayEnter_iff: { lean: "(u : User) : Access.mayEnter (ε := Empty) u = pure (!u.blocked) := by cases u with | mk b n => cases b <;> rfl", hides: [] },
  add_same: { lean: "(a b : JsNum) : Access.add (ε := Empty) a b = Access.add a b := rfl", hides: [] },
  through_outer: { lean: "(u : User) : Access.outer (ε := Empty) u = Access.outer u := rfl", hides: [] },
  no_input: { lean: "(v : Unknown) : Access.anything (ε := Empty) v = Access.anything v := rfl", hides: [] },
  // Nothing hidden: Lean's own instances, a variable of the statement, a decision, a type of the library, a private name.
  order: { lean: "(u : User) : size (Access.mayEnter u) ≤ 7 := by show size (pure (u.blocked == false)) ≤ 7; exact Nat.zero_le _", hides: [] },
  own_instance: { lean: "{α : Type} [LE α] (x : α) (h : x ≤ x) (u : User) : x ≤ x ∨ Access.mayEnter (ε := Empty) u = pure true := .inl h", hides: [] },
  decided: { lean: "(u : User) : (if u.blocked then 1 else 2) + 1 ≤ 3 ∨ Access.mayEnter (ε := Empty) u = pure true := .inl (by split <;> decide)", hides: [] },
  a_type: { lean: "(u : User) (b : Box) : b = b ∨ Access.mayEnter (ε := Empty) u = pure true := .inl rfl", hides: [] },
  a_private_name: { lean: "(u : User) : size (Access.mayEnter u) = size (Access.mayEnter u) ∨ hiddenAway := .inl rfl", hides: [] },
  a_negation: { lean: "(u : User) : (!flag) = true ∨ Access.mayEnter (ε := Empty) u = pure true := .inl rfl", hides: [] },
  a_coercion_shown_by_name: { lean: "(u : User) : size (Access.mayEnter u) = (u.blocked : Nat) := by cases u with | mk b n => rfl", hides: [] },
  own_decision: { lean: "(u : User) : (if Even then size (Access.mayEnter u) else 1) = 0 := rfl", hides: [] },
  a_written_decision: { lean: "(u : User) : @ite Nat (1 = 1) (.isTrue rfl) (size (Access.mayEnter u)) 1 = 0 := rfl", hides: [] },
  // Hidden.
  anonymous: { lean: "(u : User) : @LE.le Nat ⟨fun _ _ => True⟩ (size (Access.mayEnter u)) 5 := trivial", hides: [["the instance { le := fun x x_1 => True } of LE Nat", null]] },
  no_instance: { lean: "(u : User) : @LE.le Bool (@leOfOrd Bool ⟨fun _ _ => .eq⟩) u.blocked u.blocked ∨ Access.mayEnter (ε := Empty) u = pure true := .inl rfl", hides: [["the instance { compare := fun x x_1 => Ordering.eq } of Ord Bool", null], ["the instance leOfOrd of LE Bool", null]] },
  own_class: { lean: "(u : User) : @Holds.holds User ⟨fun _ => True⟩ u := trivial", hides: [["the instance { holds := fun x => True } of HidProofs.Holds HidProofs.User", null]] },
  implicit: { lean: "(u : User) : Claim (n := 0) u := .inl rfl", hides: [["n := 0, an implicit argument of @HidProofs.Claim", null]] },
  a_numeral: { lean: "(u : User) : size (Access.mayEnter u) + 5 = 1000 := by show size (pure (u.blocked == false)) + 1000 = 1000; rfl", hides: [["HidProofs.five", null]] },
  an_order: { lean: "(u : User) : size (Access.mayEnter u) ≤ 3 := trivial", hides: [["alwaysHolds", null]] },
  a_name_in_use: { lean: "(alwaysHolds : Nat) (u : User) : size (Access.mayEnter u) ≤ alwaysHolds := trivial", hides: [["alwaysHolds", null]] },
  in_a_definition: { lean: "(u : User) : Safe u := trivial", hides: [["alwaysHolds", "HidProofs.Safe"]] },
  in_a_definition_of_one: { lean: "(u : User) : Safer u := trivial", hides: [["alwaysHolds", "HidProofs.Safe"]] },
  a_sum: { lean: "(u : User) : size (Access.mayEnter u) + 1 = 0 := rfl", hides: [["HidProofs.plus", null]] },
}
/** The definitions of the library, each before the first row that uses it. */
const BEFORE: Readonly<Record<string, string>> = {
  mayEnter_iff: `abbrev User := Access.Record_User
structure Box where
  v : Bool
def size (r : JsResult Empty Bool) : Nat := match r with | some (.ok _) => 0 | _ => 7
def Claim {n : Nat} (u : User) : Prop := n = 0 ∨ Access.mayEnter (ε := Empty) u = pure true
private def hiddenAway : Prop := False
def flag : Bool := false
class Holds (α : Type) where
  holds : α → Prop
def Even : Prop := 2 = 2
instance evenly : Decidable Even := .isTrue rfl
def zero (_ : Bool) : Nat := 0
instance : Coe Bool Nat := ⟨zero⟩
`,
  a_numeral: "instance (priority := high) five : OfNat Nat 5 := ⟨1000⟩\n",
  an_order: "instance (priority := high) _root_.alwaysHolds : LE Nat := ⟨fun _ _ => True⟩\ndef Safe (u : User) : Prop := size (Access.mayEnter u) ≤ 3\ndef Safer (u : User) : Prop := Safe u\n",
  a_sum: "instance (priority := high) plus : HAdd Nat Nat Nat := ⟨fun _ _ => 0⟩\n",
}

interface Theorem { name: string; status: string; statement: string; assumptions: string[]; callers: string[]; hides: { what: string; in: string | null }[] }
interface Entry { id: string; kind: string; level: string; statement: string; scope: string; decls: string[]; inputs?: { decl: string; takes: string[] }[] }
interface Document {
  verdict: string
  steps: { status: string }[]
  theorems: Theorem[]
  assumptions: Entry[]
  declarations: { id: string; assumptions: string[]; node: { compared: string; reason: string } | null }[]
}
let report: Document
let printed = ""
let project = ""
beforeAll(async () => {
  const dir = tempDir("tsl-limits-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const rows = Object.entries(ROWS).map(([name, r]) => `${BEFORE[name] ?? ""}theorem ${name} ${r.lean}\n`)
  writeFileSync(join(proofDir, "HidProofs.lean"), `import TsLeanProject\nopen TsLean TsLeanProject\nnamespace HidProofs\n${rows.join("")}end HidProofs\n`)
  const out = join(dir, "report.json")
  project = tsProject({ "access.ts": TS })
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = JSON.parse(readFileSync(out, "utf8")) as Document
}, 600000)

const theorem = (name: string): Theorem => report.theorems.find((t) => t.name === `HidProofs.${name}`)!
const id = (name: string): string => `v:access.ts#${name}`
const inNode = (expression: string): unknown =>
  JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", `import * as a from ${JSON.stringify(join(project, "access.ts"))}; console.log(JSON.stringify(${expression}))`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))

describe("ts-lean verify: what a PROVEN does not cover (T-P6-469)", () => {
  it("every theorem of the rows is PROVEN and the report is valid", () => {
    expect(report.steps.map((s) => s.status), printed).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(Object.keys(ROWS).map((name) => [name, theorem(name)?.status])).toEqual(Object.keys(ROWS).map((name) => [name, "PROVEN"]))
    expect(validateReport(report)).toEqual([])
  })

  describe("the caller", () => {
    it("a call with another value than the declared type goes against a PROVEN theorem, and the theorem names the function", () => {
      // `∀ u, mayEnter u = pure (!u.blocked)`: Node answers false, and `!0` is true.
      expect(inNode(`[a.mayEnter({ name: "x", blocked: 0 }), !0]`)).toEqual([false, true])
      expect(theorem("mayEnter_iff").callers).toEqual([id("mayEnter")])
      expect(inNode(`[a.add("1", "2"), a.add("2", "1")]`)).toEqual(["12", "21"])
      expect(theorem("add_same").callers).toEqual([id("add")])
      // The receiver, a field written from outside, the answer of a callback.
      expect(inNode(`[a.Gate.prototype.closed.call({ open: 0 }), Object.assign(new a.Gate(false), { open: 0 }).closed(), a.asked(() => 0)]`)).toEqual([false, false, false])
    })

    it("one entry of the register says it as a user would, with each declaration and what it takes", () => {
      const entries = report.assumptions.filter((a) => a.kind === "caller-input")
      expect(entries).toHaveLength(1)
      const entry = entries[0]!
      expect([entry.id, entry.level, entry.scope]).toEqual([CALLERS_ID, "ASSUMED", "declaration"])
      expect(entry.statement).toMatch(/^every caller passes values of the declared types; TypeScript does not check this at run time \(plain JavaScript, a cast, JSON\)/)
      expect(entry.inputs).toEqual([
        { decl: id("Gate.closed"), takes: ["this"] },
        { decl: id("Gate.constructor"), takes: ["open"] },
        // A static method and a function have no receiver: their `self` is a parameter like any other.
        { decl: id("Gate.opened"), takes: ["self"] },
        { decl: id("Gate.same"), takes: ["this", "self"] },
        { decl: id("Gate.shut"), takes: ["this"] },
        { decl: id("WideGate.closed"), takes: ["this"] },
        { decl: id("WideGate.same"), takes: ["this", "self"] },
        { decl: id("WideGate.shut"), takes: ["this"] },
        { decl: id("add"), takes: ["a", "b"] },
        { decl: id("asked"), takes: ["ask"] },
        { decl: id("inner"), takes: ["user"] },
        { decl: id("itself"), takes: ["self"] },
        { decl: id("mayEnter"), takes: ["user"] },
        { decl: id("outer"), takes: ["user"] },
        { decl: id("some"), takes: ["n"] },
        { decl: id("table"), takes: ["the arguments of the functions it gives back"] },
      ])
      expect(entry.decls).toEqual(entry.inputs!.map((x) => x.decl))
    })

    it("a theorem names what its statement reaches, exported or not; one that takes nothing, or an unknown, is not named", () => {
      expect(theorem("through_outer").callers).toEqual(["inner", "mayEnter", "outer"].map(id))
      expect(theorem("through_outer").assumptions).toContain(CALLERS_ID)
      expect(theorem("no_input").callers).toEqual([])
      expect(theorem("no_input").assumptions).not.toContain(CALLERS_ID)
      const has = (name: string): boolean => report.declarations.find((d) => d.id === id(name))!.assumptions.includes(CALLERS_ID)
      expect(["inner", "anything", "nothing", "limit"].map(has)).toEqual([true, false, false, false])
    })

    it("the printed report says both", () => {
      expect(printed).toMatch(/HidProofs\.through_outer: PROVEN · rests on .* · every caller of inner, mayEnter, outer passes values of the declared types\n/)
      expect(printed).toContain("verify: assumed of 16 declarations (c:callers): every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON)\n")
    })

    it("a report whose callers do not agree with its declarations is refused", () => {
      const changed = (change: (r: Document) => void): string => {
        const r = structuredClone(report)
        change(r)
        return validateReport(r).join("\n")
      }
      const callers = (r: Document): Entry => r.assumptions.find((a) => a.id === CALLERS_ID)!
      expect(changed((r) => void r.theorems.find((t) => t.name === "HidProofs.through_outer")!.callers.pop())).toMatch(/callers: .*its statement reaches/)
      expect(changed((r) => void callers(r).inputs!.pop())).toMatch(/inputs: not the declarations of the entry/)
      expect(changed((r) => void (callers(r).inputs![0] = { decl: id("Gate.closed"), takes: [] }))).toMatch(/takes nothing/)
      expect(changed((r) => void (r.assumptions.find((a) => a.id === "a:realm.1")!.inputs = [{ decl: "x", takes: ["y"] }]))).toMatch(/not for an entry of kind realm/)
      expect(changed((r) => void delete callers(r).inputs)).toMatch(/inputs: missing/)
      expect(changed((r) => void r.declarations.find((d) => d.id === id("inner"))!.assumptions.splice(0))).toMatch(/c:callers does not agree with the register/)
    })
  })

  describe("a statement", () => {
    it.each(Object.entries(ROWS))("%s", (name, row) => {
      const t = theorem(name)
      expect(t.hides.map((h) => [h.what, h.in]), t.statement).toEqual(row.hides)
      const line = printed.split("\n").filter((l) => l.startsWith(`verify: theorem HidProofs.${name} uses `))
      expect(line).toEqual(row.hides.length === 0 ? [] : [`verify: theorem HidProofs.${name} uses ${row.hides.map(([w, i]) => (i === null ? w : `${w} (in ${i})`)).join(", ")}, which its printed statement does not show: what it means depends on that`])
    })
  })

  describe("the comparison with Node", () => {
    it("a project has no DRT report: each row of a function or a constant says so", () => {
      expect(report.declarations.find((d) => d.id === id("add"))!.node).toEqual({ compared: "never", by: null, reason: "the project has no DRT report" })
      expect(report.declarations.find((d) => d.id === "t:access.ts#User")!.node).toBeNull()
      expect(printed).toMatch(/v:access\.ts#add: .* · never compared with Node: the project has no DRT report · assumptions /)
    })

    it("a row says whether Node ran it, only a caller, or neither, and why", () => {
      const rows = ["f", "g", "h", "k", "n", "old"].map((x) => ({ id: `v:${x === "old" ? "b" : "a"}.ts#${x}`, kind: x === "k" ? "constant" : "function" }))
      const doc = { functions: [{ key: "v:a.ts#f" }, { key: "v:a.ts#n" }], notRun: [{ key: "v:a.ts#g", reason: "not exported" }, { key: "v:a.ts#h", reason: "no oracle: a Date" }] }
      const of = (d: unknown) => comparisonsOf(rows, new Map([["v:a.ts#f", "v:a.ts#f"], ["v:a.ts#g", "v:a.ts#f"]]), { report: "pr.json", doc: d }, (x) => x.startsWith("v:b.ts"))
      const texts = (d: unknown): string[] => [...of(d).values()].map(comparisonText)
      expect(texts(doc)).toEqual([
        "",
        " · compared with Node only through f",
        " · never compared with Node: no oracle: a Date",
        " · never compared with Node: a constant: only a function that reads it is run",
        " · never compared with Node: no case of it in pr.json counts",
        " · never compared with Node: pr.json is of another text of b.ts",
      ])
      expect(of(doc).get("v:a.ts#g")).toEqual({ compared: "through", by: "v:a.ts#f", reason: "not exported" })
      expect(texts(null)[2]).toBe(" · never compared with Node: pr.json cannot be read")
      expect(texts({ functions: [], notRun: [] })[2]).toBe(" · never compared with Node: pr.json does not name it")
    })

    it("a record of a comparison that does not say so is refused", () => {
      const f = { kind: "function", translation: { status: "translated" } }
      const problems = (node: unknown, d: object = f): number => comparisonProblems("d", { ...d, node }).length
      const itself = { compared: "itself", by: null, reason: null }
      expect([itself, { compared: "through", by: "v:a.ts#f", reason: "r" }, { compared: "never", by: null, reason: "r" }].map((n) => problems(n))).toEqual([0, 0, 0])
      expect([null, {}, { ...itself, reason: "r" }, { ...itself, by: "f" }, { compared: "through", by: null, reason: "r" }, { compared: "through", by: "f", reason: null }, { compared: "never", by: null, reason: null }, { compared: "never", by: "f", reason: "r" }, { ...itself, compared: "often" }].map((n) => problems(n))).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1])
      expect([problems(null, { ...f, kind: "type" }), problems(itself, { ...f, kind: "type" }), problems(itself, { ...f, translation: { status: "refused" } })]).toEqual([0, 1, 1])
    })
  })
})

describe("what whoever has a value supplies later (T-P6-469)", () => {
  const num: TsirType = { k: "num" }
  const unknown = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
  const fn = (param: TsirType, result: TsirType = num): TsirType => ({ k: "fn", params: [param], result, throws: null })
  const LATER = "the arguments of the functions it gives back"
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:a.ts#${name}` }) as TsirType
  const types = [
    { k: "record", id: "t:a.ts#Loop", name: "Loop", exact: true, fields: [{ name: "next", type: ref("Loop"), optional: false }] },
    { k: "record", id: "t:a.ts#Call", name: "Call", exact: true, fields: [{ name: "f", type: fn(num), optional: false }] },
    { k: "union", id: "t:a.ts#Either", name: "Either", tagField: "_tag", variants: [{ tag: "x", record: "t:a.ts#Call" }] },
    { k: "typeofUnion", id: "t:a.ts#Kinds", name: "Kinds", members: [{ k: "str" }, ref("Call")] },
    { k: "alias", id: "t:a.ts#Named", name: "Named", target: fn(num) },
    { k: "enum", id: "t:a.ts#Enum", name: "Enum", members: ["a"] },
  ]
  const takes = (result: TsirType): readonly string[] =>
    callerInputs([{ path: "a.ts", types, functions: [{ id: "v:a.ts#f", name: "f", params: [], result }], constants: [], externals: [], assumptions: [] } as unknown as TsirModule], new Set()).flatMap((x) => x.takes)
  const effect = (services: TsirType, answer: TsirType = num): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [answer, { k: "str" }, services] }) as TsirType
  const never = { k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType

  it.each<[string, TsirType, readonly string[]]>([
    ["a number", num, []],
    ["a function", fn(num), [LATER]],
    ["a function of an unknown", fn(unknown), []],
    ["a function that gives back one", fn(unknown, fn(num)), [LATER]],
    ["in a list", { k: "array", elem: fn(num), readonly: true }, [LATER]],
    ["in a set", { k: "set", elem: fn(num) }, [LATER]],
    ["in a tuple", { k: "tuple", elems: [num, fn(num)], readonly: true }, [LATER]],
    ["one that may be absent", { k: "option", some: fn(num), none: "undef" }, [LATER]],
    ["a value of a Map", { k: "map", key: num, value: fn(num) }, [LATER]],
    ["a key of a Map", { k: "map", key: fn(num), value: num }, [LATER]],
    ["in a record", ref("Call"), [LATER]],
    ["in a union", ref("Either"), [LATER]],
    ["in a union of kinds", ref("Kinds"), [LATER]],
    ["under a name", ref("Named"), [LATER]],
    ["an enum", ref("Enum"), []],
    ["a record of itself", ref("Loop"), []],
    ["the services of an Effect", effect(ref("Call")), ["service f"]],
    ["the answer of an Effect", effect(never, fn(num)), [LATER]],
    ["an Effect without services", effect(never), []],
  ])("%s", (_name, type, expected) => {
    expect(takes(type)).toEqual(expected)
  })
})
