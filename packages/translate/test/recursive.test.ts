import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { FACADE } from "../src/facade.ts"
import { translate } from "../src/index.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { expectRejected } from "./support/rejected.ts"
import { translateOne } from "./support/translate-one.ts"

/** Recursive and mutually recursive named types, and discriminated unions as
 * genuine inductives (T-P0-29). The text tests pin the declaration forms; the
 * Lean tests type-check the emitted program with the real compiler, evaluate
 * the first corpus `partial_fixpoint` functions with `#guard`, and run
 * controls that prove each design choice is forced by Lean, not by taste. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }

const ref = (path: string, name: string): TsirType => ({ k: "ref", decl: `t:${path}#${name}` }) as TsirType
const record = (path: string, name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({ k: "record", id: `t:${path}#${name}`, name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as TsirTypeDecl
const union = (path: string, name: string, variants: readonly [string, string][]): TsirTypeDecl =>
  ({ k: "union", id: `t:${path}#${name}`, name, tagField: "_tag", variants: variants.map(([tag, rec]) => ({ tag, record: `t:${path}#${rec}` })) }) as TsirTypeDecl
const mod = (path: string, types: readonly TsirTypeDecl[], functions: TsirModule["functions"] = []): TsirModule =>
  ({ path, types, functions, constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
/** The module's type namespace block, as `translate()` wrote it into the module file (without the header comment). */
const typeText = (m: TsirModule): string => {
  const t = translate([m])
  const lines = t.files[t.modules.get(m.path)!.file]!.split("\n")
  const start = lines.findIndex((l) => l.startsWith("namespace ")) + 2
  return lines.slice(start, lines.indexOf(`end ${t.modules.get(m.path)!.lean}`)).join("\n")
}

function e(k: Record<string, unknown>, type: TsirType = NUM): TsirExpr {
  return { type, span: SPAN, ...k } as unknown as TsirExpr
}
function fn(path: string, name: string, params: [string, TsirType][], result: TsirType, body: readonly unknown[]) {
  return {
    id: `v:${path}#${name}`, name, exported: true, typeParams: [],
    params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span: SPAN, specs: null,
  } as unknown as TsirModule["functions"][number]
}
/** The declarations of `Shapes.lean`, where a recursive type has its shape (T-P6-458), each shape written as the name that `m`
 * has for it. */
const shapeText = (m: TsirModule): string => {
  const file = translate([m]).files["TsLeanCorpus/Shapes.lean"]!
  let text = file.slice(file.indexOf("namespace TsLeanCorpus.Shapes"))
  for (const [, own, shape] of typeText(m).matchAll(/^abbrev (\w+) := TsLeanCorpus\.Shapes\.(\w+)$/gm)) text = text.replaceAll(shape!, own!)
  return text
}
/** The type of a field that no shape has: a record that holds it stays a declaration of its module, also in a cycle. */
const LOST: readonly [string, TsirType] = ["lost", { k: "ref", decl: "t:m.ts#Nowhere" } as TsirType]
const lost = (decl: TsirTypeDecl): TsirTypeDecl => (decl.k === "record" ? { ...decl, fields: [...decl.fields, { name: LOST[0], type: LOST[1], optional: false }] } : decl) as TsirTypeDecl
/** The module's file as `translate()` wrote it. */
const funText = (m: TsirModule): string => translateOne({ module: m }).text

const P = "m.ts"
const NODE = ref(P, "Node")
const node = record(P, "Node", [["name", STR], ["kids", { k: "array", elem: NODE, readonly: true } as TsirType]])
const left = record(P, "Left", [["right", { k: "option", some: ref(P, "Right"), none: "undef" } as TsirType]])
const right = record(P, "Right", [["lefts", { k: "array", elem: ref(P, "Left"), readonly: true } as TsirType]])
const COND = ref(P, "Cond")
const cond = union(P, "Cond", [["Leaf", "CondLeaf"], ["Not", "CondNot"], ["Rules", "CondRules"]])
const condLeaf = record(P, "CondLeaf", [["ok", { k: "bool" } as TsirType]])
const condNot = record(P, "CondNot", [["inner", COND]])
const condRules = record(P, "CondRules", [["rules", { k: "array", elem: ref(P, "Weighted"), readonly: true } as TsirType]])
const weighted = record(P, "Weighted", [["condition", COND], ["weight", NUM]])

describe("recursive type groups are emitted as one group (T-P0-29)", () => {
  it("a self-recursive record is a plain recursive structure, no mutual block, no deriving", () => {
    expect(shapeText(mod(P, [node]))).toBe("namespace TsLeanCorpus.Shapes\n\nstructure Record_Node where\n  kids : (List TsLeanCorpus.Shapes.Record_Node)\n  name : TsLean.JsString\n\nend TsLeanCorpus.Shapes\n")
    const text = typeText(mod(P, [lost(node)]))
    expect(text).toContain("structure Record_Node where")
    expect(text).toContain("kids : (List TsLeanCorpus.M.Record_Node)")
    expect(text).not.toContain("mutual")
    expect(text).not.toContain("deriving")
  })

  it("a mutually recursive record pair is one mutual block, in declaration order", () => {
    const shapes = shapeText(mod(P, [left, right]))
    expect(shapes).toMatch(/^mutual\n(?: {2}.*\n){4}end\n\n/m)
    expect(shapes).toContain("  structure Record_Left where\n    right : (Option TsLeanCorpus.Shapes.Record_Right)\n")
    expect(shapes).toContain("  structure Record_Right where\n    lefts : (List TsLeanCorpus.Shapes.Record_Left)\n")
    const text = typeText(mod(P, [left, lost(right)]))
    expect(text).toBe(
      [
        "mutual",
        "  structure Record_Left where",
        "    right : (Option TsLeanCorpus.M.Record_Right)",
        "  structure Record_Right where",
        "    lefts : (List TsLeanCorpus.M.Record_Left)",
        "    lost : TsLeanCorpus.M.Record_Nowhere",
        "end",
      ].join("\n"),
    )
  })

  it("a union/record group is one mutual block with an inductive, followed by the tag and narrowing helpers", () => {
    const shapes = shapeText(mod(P, [condLeaf, condNot, condRules, weighted, cond]))
    expect(shapes).toContain("  inductive Union_Cond where\n    | Leaf (v : TsLeanCorpus.Shapes.Record_CondLeaf)\n    | Not (v : TsLeanCorpus.Shapes.Record_CondNot)\n    | Rules (v : TsLeanCorpus.Shapes.Record_CondRules)\n")
    expect(shapes).toContain("  structure Record_Weighted where\n    condition : TsLeanCorpus.Shapes.Union_Cond\n    weight : TsLean.JsNum\n")
    expect(shapes.indexOf("structure Record_CondLeaf")).toBeLessThan(shapes.indexOf("mutual"))
    expect(shapes.indexOf("\nend\n")).toBeLessThan(shapes.indexOf("def Union_Cond.tsTag"))
    expect(shapes).toContain("def Union_Cond.tsAs_Rules : TsLeanCorpus.Shapes.Union_Cond → Option TsLeanCorpus.Shapes.Record_CondRules\n  | .Rules v => some v\n  | _ => none")
    const m = mod(P, [condLeaf, condNot, condRules, lost(weighted), cond])
    const text = typeText(m)
    expect(text).toContain("mutual\n")
    expect(text).toContain("  inductive Union_Cond where\n    | Leaf (v : TsLeanCorpus.M.Record_CondLeaf)\n    | Not (v : TsLeanCorpus.M.Record_CondNot)\n    | Rules (v : TsLeanCorpus.M.Record_CondRules)")
    expect(text).toContain("  structure Record_Weighted where\n    condition : TsLeanCorpus.M.Union_Cond\n    weight : TsLean.JsNum\n    lost : TsLeanCorpus.M.Record_Nowhere")
    // the acyclic variant record stays outside the group, before it (it is a canonical shape)
    expect(text.indexOf("abbrev Record_CondLeaf")).toBeLessThan(text.indexOf("mutual"))
    expect(text.indexOf("\nend\n")).toBeLessThan(text.indexOf("def Union_Cond.tsTag"))
    expect(text).toContain("def Union_Cond.tsAs_Rules : TsLeanCorpus.M.Union_Cond → Option TsLeanCorpus.M.Record_CondRules\n  | .Rules v => some v\n  | _ => none")
    expect(text).not.toContain("TslValue")
  })

  it("an acyclic union is one inductive of the program, abbreviated in its module with an alias for each name under it", () => {
    const flag = record(P, "FlagOn", [["level", NUM]])
    const off = record(P, "FlagOff", [])
    const m = mod(P, [union(P, "Flag", [["On", "FlagOn"], ["Off", "FlagOff"]]), flag, off])
    const text = typeText(m)
    expect(text).not.toContain("mutual")
    expect(text).not.toContain("inductive")
    expect(text).toMatch(/^abbrev Union_Flag := (TsLeanCorpus\.Shapes\.Union_Off_On_[0-9a-f]{8})\nnamespace Union_Flag\nexport \1 \(On Off tsTag tsAs_On tsAs_Off\)\nend Union_Flag$/m)
    expect(translate([m]).files["TsLeanCorpus/Shapes.lean"]).toMatch(/^inductive Union_Off_On_[0-9a-f]{8} where\n {2}\| Off \(v : TsLeanCorpus\.Shapes\.Shape_empty_[0-9a-f]{8}\)\n {2}\| On \(v : TsLeanCorpus\.Shapes\.Shape_level_[0-9a-f]{8}\)$/m)
  })

  it("a record of a recursive union has a shape as every other record, unless a type on the way has none (T-P6-458)", () => {
    const whole = translate([mod(P, [condLeaf, condNot, condRules, weighted, cond])]).files["TsLeanCorpus/Shapes.lean"]!
    expect(whole.match(/^ *structure Shape_/gm)).toHaveLength(4)
    expect(whole.match(/^ *inductive Union_/gm)).toHaveLength(1)
    const m = mod(P, [condLeaf, condNot, condRules, lost(weighted), cond])
    const t = translate([m])
    const shapes = t.files["TsLeanCorpus/Shapes.lean"]!
    expect(shapes.includes("Union_Cond") || shapes.includes("TslValue")).toBe(false)
    expect(shapes.match(/^structure Shape_/gm)).toHaveLength(1) // only CondLeaf { ok } is canonical
    expect(typeText(m)).toContain("abbrev Record_CondLeaf := TsLeanCorpus.Shapes.Shape_ok_")
  })

  it("everything outside a group that it mentions is emitted before the group", () => {
    const tagged = record(P, "Tagged", [["node", NODE], ["mode", { k: "ref", decl: `t:${P}#Mode` } as TsirType]])
    const mode = { k: "enum", id: `t:${P}#Mode`, name: "Mode", members: ["a", "b"] } as TsirTypeDecl
    const shapes = shapeText(mod(P, [tagged, node, mode]))
    expect(shapes.indexOf("structure Record_Node")).toBeGreaterThan(0)
    expect(shapes.indexOf("structure Record_Node")).toBeLessThan(shapes.indexOf("structure Record_Tagged"))
    const text = typeText(mod(P, [tagged, lost(node), mode]))
    expect(text.indexOf("abbrev Enum_Mode")).toBeLessThan(text.indexOf("structure Record_Tagged"))
    expect(text.indexOf("structure Record_Node")).toBeLessThan(text.indexOf("structure Record_Tagged"))
  })
})

describe("unions in expressions (T-P0-29)", () => {
  const m = mod(P, [condLeaf, condNot, condRules, weighted, cond])
  /** `expr` as the returned value of a function whose parameter `c` is a `Cond`. */
  const probe = (expr: TsirExpr) => translateOne({ expr }, { path: P, types: m.types, params: { c: COND } })

  it("the tag of a union value is its tag function; a test compares it with the literal", () => {
    const test = e({ k: "typeTest", op: "tagEq", value: "Rules", arg: e({ k: "var", ref: "l:c" }, COND) }, { k: "bool" })
    expect(probe(test).bodyLines).toEqual(['return ((TsLeanCorpus.M.Union_Cond.tsTag c) == (TsLean.JsString.ofUtf16 "Rules"))'])
    const tag = e({ k: "field", name: "_tag", optionalChain: false, obj: e({ k: "var", ref: "l:c" }, COND) }, STR)
    expect(probe(tag).bodyLines).toEqual(["return (TsLeanCorpus.M.Union_Cond.tsTag c)"])
  })

  it("a union local read at one of its variants is narrowed through the checked extractor", () => {
    const rulesOf = e({ k: "field", name: "rules", optionalChain: false, obj: e({ k: "var", ref: "l:c" }, ref(P, "CondRules")) }, { k: "array", elem: ref(P, "Weighted"), readonly: true })
    const emitted = probe(rulesOf).bodyLines
    expect(emitted.slice(0, -1)).toEqual(["let c_Rules_1 ← (TsLeanCorpus.M.Union_Cond.tsAs_Rules c).getDM (TsLean.failModel TsLean.ModelError.unsupported)"])
    expect(emitted.at(-1)).toBe("return c_Rules_1.rules")
  })

  it("a variant record returned where the union is expected is wrapped in its constructor, and so are array elements", () => {
    const body = [{ k: "return", value: e({ k: "object", decl: `t:${P}#CondLeaf`, fields: [{ name: "_tag", value: e({ k: "lit", value: "Leaf" }, STR) }, { name: "ok", value: e({ k: "lit", value: true }, { k: "bool" }) }] }, ref(P, "CondLeaf")) }]
    const text = funText(mod(P, m.types, [fn(P, "leaf", [], COND, body)]))
    expect(text).toContain("return (TsLeanCorpus.M.Union_Cond.Leaf ({ ok := true } : TsLeanCorpus.M.Record_CondLeaf))")
    const many = [{ k: "return", value: e({ k: "array", items: [{ k: "item", value: e({ k: "var", ref: "l:v" }, ref(P, "CondLeaf")) }] }, { k: "array", elem: ref(P, "CondLeaf"), readonly: false }) }]
    const arrays = funText(mod(P, m.types, [fn(P, "many", [["v", ref(P, "CondLeaf")]], { k: "array", elem: COND, readonly: true } as TsirType, many)]))
    expect(arrays).toContain("(_root_.List.map (fun x => (TsLeanCorpus.M.Union_Cond.Leaf x)) ")
  })

  it("a record built where a differently declared record of the same fields is expected is that record: the two are one Lean type (T-P6-458)", () => {
    const anon = record(P, "AnonWeighted", [["condition", COND], ["weight", NUM]])
    const both = [...m.types, anon]
    const value = e({ k: "object", decl: `t:${P}#AnonWeighted`, fields: [{ name: "condition", value: e({ k: "var", ref: "l:c" }, COND) }, { name: "weight", value: e({ k: "lit", value: 1 }) }] }, ref(P, "AnonWeighted"))
    const text = funText(mod(P, both, [fn(P, "weigh", [["c", COND]], ref(P, "Weighted"), [{ k: "return", value: value }])]))
    expect(text).toContain("return ({ condition := c, weight := (TsLean.JsNum.int 1) } : TsLeanCorpus.M.Record_AnonWeighted)")
  })

  it("a conditional whose branches differ from its type coerces each branch", () => {
    const branch = (v: string, t: TsirType) => e({ k: "var", ref: `l:${v}` }, t)
    const value = e({ k: "cond", test: e({ k: "lit", value: true }, { k: "bool" }), then: branch("c", COND), else: branch("l", ref(P, "CondLeaf")) }, COND)
    const text = funText(mod(P, m.types, [fn(P, "pick", [["c", COND], ["l", ref(P, "CondLeaf")]], COND, [{ k: "return", value }])]))
    expect(text).toContain("(if true then c else (TsLeanCorpus.M.Union_Cond.Leaf l))")
  })
})

describe("bodies that cannot fall off their end (T-P0-29)", () => {
  const branchOnly = [{ k: "if", cond: e({ k: "lit", value: true }, { k: "bool" }), then: [{ k: "return", value: e({ k: "lit", value: 1 }) }], else: [] }]
  it("a value-returning body whose end is reachable closes with a model failure, never a wrong value", () => {
    const text = translateOne({ module: mod(P, [], [fn(P, "f", [], NUM, branchOnly)]) }).declarationText
    expect(text).toMatch(/\n {4}TsLean\.failModel TsLean\.ModelError\.unsupported\n?$/)
  })
  it("a body that always leaves through return, and a void or optional result, get no terminal", () => {
    const always = [{ k: "if", cond: e({ k: "lit", value: true }, { k: "bool" }), then: [{ k: "return", value: e({ k: "lit", value: 1 }) }], else: [{ k: "return", value: e({ k: "lit", value: 2 }) }] }]
    expect(funText(mod(P, [], [fn(P, "g", [], NUM, always)]))).not.toContain("failModel")
    expect(funText(mod(P, [], [fn(P, "h", [], { k: "void" } as TsirType, branchOnly)]))).not.toContain("failModel")
    expect(funText(mod(P, [], [fn(P, "i", [], { k: "option", some: NUM, none: "undef" } as TsirType, branchOnly)]))).not.toContain("failModel")
  })
})

describe("array methods with a callback use the monadic facade (T-P0-29)", () => {
  const lambda = e({ k: "lambda", params: [{ id: "l:r", name: "r", type: NODE }], body: [{ k: "return", value: e({ k: "field", name: "name", optionalChain: false, obj: e({ k: "var", ref: "l:r" }, NODE) }, STR) }], captures: [] }, { k: "fn", params: [NODE], result: STR, throws: null } as unknown as TsirType)
  const self = e({ k: "var", ref: "l:t" }, NODE)
  const kids = e({ k: "field", name: "kids", optionalChain: false, obj: self }, { k: "array", elem: NODE, readonly: true })
  const listOfStr = { k: "array", elem: STR, readonly: false } as TsirType
  // The form is the front end's recorded decision, which the translator reads (`libCall.form`).
  const call = (model: string, type: TsirType) => e({ k: "libCall", model, form: `Array.${model.split(".").pop()}`, receiver: kids, args: [lambda] }, type)

  it("map, filter, some and every apply the callback first and the receiver last", () => {
    const m = mod(P, [node], [fn(P, "names", [["t", NODE]], listOfStr, [{ k: "return", value: call("lib:es/ReadonlyArray#prototype.map", listOfStr) }])])
    expect(funText(m)).toContain("TsLean.Array.mapM (fun (r : TsLeanCorpus.M.Record_Node) => do")
    expect(funText(m)).toMatch(/\) t\.kids\n/)
    // A `filter` by no type predicate is typed at its receiver's elements: another element type is a narrowing (T-P6-134).
    const listOfNode = { k: "array", elem: NODE, readonly: false } as TsirType
    for (const [model, fnName] of [["filter", "filterM"], ["some", "someM"], ["every", "everyM"]] as const) {
      const result = model === "filter" ? listOfNode : ({ k: "bool" } as TsirType)
      const one = mod(P, [node], [fn(P, "f", [["t", NODE]], result, [{ k: "return", value: call(`lib:es/Array#prototype.${model}`, result) }])])
      expect(funText(one)).toContain(`TsLean.Array.${fnName} (fun`)
    }
  })

  it("flat is the pure receiver-only facade", () => {
    const nested = { k: "array", elem: listOfStr, readonly: true } as TsirType
    const flat = e({ k: "libCall", model: "lib:es/ReadonlyArray#prototype.flat", form: "Array.flat", receiver: e({ k: "var", ref: "l:xs" }, nested), args: [] }, listOfStr)
    expect(translateOne({ expr: flat }, { params: { xs: nested } }).bodyLines).toEqual(["return (TsLean.Array.flat xs)"])
  })
})

describe("every library call of the corpus carries a form with a facade row (T-P0-29, T-BLT-07)", () => {
  it("no libCall of a golden is emitted as a name the facade does not define", () => {
    const dir = join(REPO, "fixtures/golden/tsir")
    const calls: { readonly model: string; readonly form: unknown }[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall" && typeof node["model"] === "string") calls.push({ model: node["model"], form: node["form"] })
      for (const key of Object.keys(node)) walk(node[key])
    }
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsir.json"))) walk(JSON.parse(readFileSync(join(dir, file), "utf8")))
    expect(new Set(calls.map((c) => c.model)).size).toBeGreaterThan(3)
    const es = calls.filter((c) => c.model.startsWith("lib:es/"))
    expect(es.length).toBeGreaterThan(3)
    // Every ES call records a form, and the facade has a row for it (the table is complete by type; this checks the corpus).
    expect(es.filter((c) => typeof c.form !== "string" || !Object.hasOwn(FACADE, c.form)).map((c) => c.model)).toEqual([])
  })
})

// ---- the real compiler ------------------------------------------------------

const golden = (name: string): TsirModule => JSON.parse(readFileSync(join(REPO, `fixtures/golden/tsir/apps__${name}.tsir.json`), "utf8")) as TsirModule

const S = 'def s (x : String) : JsString := JsString.ofUtf16 x\ndef okOf {α : Type} (r : Option (Except (JsFault TslValue) α)) : Option α :=\n  match r with\n  | some (Except.ok v) => some v\n  | _ => none'

/** Values are built by hand, functions are the emitted ones, and every result
 * is asserted with `#guard`: a `partial_fixpoint` function over a recursive
 * type evaluates, and it computes what the TypeScript computes. */
const GUARDS = `
${S}
open TsLeanCorpus.Apps.RolePermissions in
def role (name : String) (perms : List String) (parents : List Record_RNode) : Record_RNode := { name := s name, perms := perms.map s, inherits := parents }
open TsLeanCorpus.Apps.PolicyTrees in
def link (op : String) (bound : JsNum) (left : Option Record_PChain) : Option Record_PChain := some { op := s op, bound, left }
open TsLeanCorpus.Apps.RolePermissions in
#guard (flattenPermissions (ε := Empty) (role "c" ["r"] [role "p" ["w"] [role "g" ["x"] []], role "q" ["y"] []])).run
  = some (.ok [s "r", s "w", s "x", s "y"])
open TsLeanCorpus.Apps.RolePermissions in
#guard (roleNames (ε := Empty) (role "c" ["r"] [role "p" ["w"] [role "g" ["x"] []]])).run
  = some (.ok [s "g", s "p", s "c"])
open TsLeanCorpus.Apps.PolicyTrees in
#guard (evalChain (ε := Empty) (link "Gte" (.int 3) (link "Lt" (.int 10) none)) (.int 5)).run = some (.ok true)
open TsLeanCorpus.Apps.PolicyTrees in
#guard (evalChain (ε := Empty) (link "Gte" (.int 30) (link "Lt" (.int 1) none)) (.int 5)).run = some (.ok false)
open TsLeanCorpus.Apps.PolicyTrees in
#guard (evalChain (ε := Empty) none (.int 5)).run = some (.ok false)
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (ruleCount (ε := Empty) (Union_Policy.Rules { rules := [{ condition := Union_Policy.HasRole ⟨s "a"⟩, effect := s "Permit" }, { condition := Union_Policy.Not ⟨Union_Policy.HasRole ⟨s "b"⟩⟩, effect := s "Deny" }] })).run
  = some (.ok (.int 2))
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (ruleCount (ε := Empty) (Union_Policy.HasRole ⟨s "a"⟩)).run = some (.ok (.int 0))
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (isRules (ε := Empty) (Union_Policy.Rules ⟨[]⟩)).run = some (.ok true)
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (isRules (ε := Empty) (Union_Policy.AllOf ⟨[]⟩)).run = some (.ok false)
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (do let p ← hasRole (ε := Empty) (s "a"); ruleCount (ε := Empty) p).run = some (.ok (.int 0))
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (do
    let leaf ← hasRole (ε := Empty) (s "a")
    let r ← makeRule (ε := Empty) leaf (s "Permit")
    let p ← rules (ε := Empty) [r, r, r]
    ruleCount (ε := Empty) p).run = some (.ok (.int 3))
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (do
    let leaf ← hasRole (ε := Empty) (s "a")
    let r ← makeRule (ε := Empty) leaf (s "Deny")
    ruleEffect (ε := Empty) r).run = some (.ok (s "Deny"))
-- simplify-policy (T-P2-22): its flatten helpers are the monadic facade in a non-recursive function too, so
-- \`simplify\` evaluates. The rendering below is the one the Node script used to compute the expected strings.
namespace TsLeanCorpus.Apps.SimplifyPolicy
def sj (xs : List JsString) : JsString :=
  match xs with
  | [] => s ""
  | x :: rest => rest.foldl (fun acc r => (acc.append (s ",")).append r) x
instance : Inhabited JsString := ⟨s ""⟩
partial def render : Union_Policy → JsString
  | .HasPermission v => (s "P:").append v.label
  | .HasRole v => (s "R:").append v.label
  | .Not v => ((s "Not(").append (render v.policy)).append (s ")")
  | .Labeled v => ((((s "L:").append v.label).append (s "(")).append (render v.policy)).append (s ")")
  | .Obliged v => ((((s "O:").append v.obligation).append (s "(")).append (render v.policy)).append (s ")")
  | .Rules v => ((s "Rules[").append (sj (v.rules.map fun r => (render r.condition).append ((s "=").append r.effect)))).append ((s "]").append v.combining)
  | .AllOf v => ((s "AllOf[").append (sj (v.policies.map render))).append ((s "]").append v.fieldStrategy)
  | .AnyOf v => ((s "AnyOf[").append (sj (v.policies.map render))).append ((s "]").append v.fieldStrategy)
def sim (p : Union_Policy) : JsResult Empty JsString := do
  let r ← simplify p
  pure (render r)
def leafR (l : String) : Union_Policy := Union_Policy.HasRole ⟨s l⟩
def leafP (l : String) : Union_Policy := Union_Policy.HasPermission ⟨s l⟩
def allOf (ps : List Union_Policy) (f : String) : Union_Policy := Union_Policy.AllOf { policies := ps, fieldStrategy := s f }
def anyOf (ps : List Union_Policy) (f : String) : Union_Policy := Union_Policy.AnyOf { policies := ps, fieldStrategy := s f }
#guard (sim (leafR "a")).run = some (.ok (s "R:a"))
#guard (sim (allOf [allOf [leafR "a", leafR "b"] "Union", leafP "p"] "Union")).run = some (.ok (s "AllOf[R:a,R:b,P:p]Union"))
#guard (sim (allOf [allOf [leafR "a", leafR "b"] "Intersection", leafP "p"] "Union")).run = some (.ok (s "AllOf[AllOf[R:a,R:b]Intersection,P:p]Union"))
#guard (sim (allOf [leafR "a"] "Union")).run = some (.ok (s "R:a"))
#guard (sim (anyOf [anyOf [leafR "a", leafR "b"] "First", leafR "c"] "First")).run = some (.ok (s "AnyOf[R:a,R:b,R:c]First"))
#guard (sim (anyOf [anyOf [leafR "a"] "Union"] "Union")).run = some (.ok (s "R:a"))
#guard (sim (Union_Policy.Not ⟨allOf [allOf [leafR "a", leafR "b"] "Union"] "Union"⟩)).run = some (.ok (s "Not(AllOf[R:a,R:b]Union)"))
#guard (sim (Union_Policy.Rules { rules := [{ condition := allOf [leafR "a"] "Union", effect := s "Allow" }, { condition := leafR "b", effect := s "Deny" }], combining := s "DenyOverrides" })).run
  = some (.ok (s "Rules[R:a=Allow,R:b=Deny]DenyOverrides"))
#guard (sim (Union_Policy.Labeled { label := s "L", policy := Union_Policy.Obliged { obligation := s "log", policy := anyOf [allOf [leafR "a", allOf [leafR "b", leafR "c"] "Union"] "Union"] "Union" } })).run
  = some (.ok (s "L:L(O:log(AllOf[R:a,R:b,R:c]Union))"))
#guard (sim (allOf [] "Union")).run = some (.ok (s "AllOf[]Union"))
#guard (sim (allOf [anyOf [leafR "a"] "Union", allOf [leafR "b"] "Union"] "Union")).run = some (.ok (s "AllOf[R:a,R:b]Union"))
end TsLeanCorpus.Apps.SimplifyPolicy
`

describe("the emitted recursive corpus type-checks and computes (real Lean)", () => {
  it("role-permissions, policy-trees, rule-policy-mutual and simplify-policy build with partial_fixpoint and ALL evaluate to the TypeScript results", { timeout: 400000 }, async () => {
    const mods = ["role-permissions", "policy-trees", "rule-policy-mutual", "simplify-policy"].map(golden)
    const text = `${HEADER(mods)}\n${mods.flatMap(moduleText).join("\n")}\n${GUARDS}`
    expect(text).toContain("partial_fixpoint")
    expect(text).toMatch(/^mutual\n(?: {2}.*\n)* {2}inductive Union_AllOf_/m)
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the same Policy/Rule group without its mutual block is rejected (the group is forced)", { timeout: 400000 }, async () => {
    const mods = ["rule-policy-mutual"].map(golden)
    const text = `${HEADER(mods)}\n${mods.flatMap(moduleText).join("\n")}`.replace(/^mutual$/m, "").replace(/^end$/m, "")
    const result = await lean(text)
    expectRejected(result, /^Unknown identifier `[^`]*\.(Union_AllOf_HasRole_Not_Rules|Shape_\w+)_\w{8}`/)
    expect(result.output).toMatch(/Unknown identifier|unknown identifier|unknown constant/i)
  })

  it("control: Lean rejects a recursive record through a function-typed field (why TSL-E109 covers functions)", { timeout: 400000 }, async () => {
    const result = await lean("import TsLean\nopen TsLean\nstructure R where\n  next : JsNum → JsResult Unit R\n")
    expectRejected(result, "non valid occurrence of the datatypes being declared")
    expect(result.output).toMatch(/non valid occurrence|positive/)
  })

  it("control: Lean 4.34 CAN derive BEq for a nested recursive structure, so the missing `deriving` is a decision, not a limit", { timeout: 400000 }, async () => {
    // Recorded for the design: a derived `BEq` would make `===` on two objects
    // structural, but JavaScript compares objects by identity (T-M0-08), so
    // no equality instance is requested for a recursive family; an `===` on
    // such objects then fails to elaborate (loudly) instead of computing a
    // different comparison.
    const result = await lean("import TsLean\nopen TsLean\nstructure R where\n  xs : List R\n  deriving BEq\n")
    expect(result.status).toBe(0)
  })
})
