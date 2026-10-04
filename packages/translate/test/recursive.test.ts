import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { emitTypeDecls } from "../src/emit.ts"
import { emitExpr, LIB_CALL_MODELS } from "../src/expr.ts"
import { emitFunctions } from "../src/funs.ts"
import { namespacePrefix } from "../src/layout.ts"
import { print } from "../src/print.ts"
import { collectShapes, renderShapesFile } from "../src/shapes.ts"
import { scopeNames } from "../src/lean-names.ts"

/** Recursive and mutually recursive named types, and discriminated unions as
 * genuine inductives (T-P0-29). The text tests pin the declaration forms; the
 * Lean tests type-check the emitted program with the real compiler, evaluate
 * the first corpus `partial_fixpoint` functions with `#guard`, and run
 * controls that prove each design choice is forced by Lean, not by taste. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
const REPO = resolve(import.meta.dirname, "../../..")

const ref = (path: string, name: string): TsirType => ({ k: "ref", decl: `t:${path}#${name}` }) as TsirType
const record = (path: string, name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({ k: "record", id: `t:${path}#${name}`, name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as TsirTypeDecl
const union = (path: string, name: string, variants: readonly [string, string][]): TsirTypeDecl =>
  ({ k: "union", id: `t:${path}#${name}`, name, tagField: "_tag", variants: variants.map(([tag, rec]) => ({ tag, record: `t:${path}#${rec}` })) }) as TsirTypeDecl
const mod = (path: string, types: readonly TsirTypeDecl[], functions: TsirModule["functions"] = []): TsirModule =>
  ({ path, types, functions, constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
const declsOf = (m: TsirModule) => new Map(m.types.map((d) => [d.id as string, d]))
const typeText = (m: TsirModule): string => emitTypeDecls(m, declsOf(m)).join("\n")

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
const funText = (m: TsirModule): string => {
  let counter = 0
  const decls = declsOf(m)
  return emitFunctions(m, {
    fresh: (b: string) => `${b}_${++counter}`, decls, modulePath: m.path,
    fnSigs: new Map(m.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }])),
  }).join("\n")
}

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
    const text = typeText(mod(P, [node]))
    expect(text).toContain("structure Record_Node where")
    expect(text).toContain("kids : (List TsLeanCorpus.M.Record_Node)")
    expect(text).not.toContain("mutual")
    expect(text).not.toContain("deriving")
  })

  it("a mutually recursive record pair is one mutual block, in declaration order", () => {
    const text = typeText(mod(P, [left, right]))
    expect(text).toBe(
      [
        "mutual",
        "  structure Record_Left where",
        "    right : (Option TsLeanCorpus.M.Record_Right)",
        "  structure Record_Right where",
        "    lefts : (List TsLeanCorpus.M.Record_Left)",
        "end",
      ].join("\n"),
    )
  })

  it("a union/record group is one mutual block with an inductive, followed by the tag and narrowing helpers", () => {
    const m = mod(P, [condLeaf, condNot, condRules, weighted, cond])
    const text = typeText(m)
    expect(text).toContain("mutual\n")
    expect(text).toContain("  inductive Union_Cond where\n    | Leaf (v : TsLeanCorpus.M.Record_CondLeaf)\n    | Not (v : TsLeanCorpus.M.Record_CondNot)\n    | Rules (v : TsLeanCorpus.M.Record_CondRules)")
    expect(text).toContain("  structure Record_Weighted where\n    condition : TsLeanCorpus.M.Union_Cond\n    weight : TsLean.JsNum")
    // the acyclic variant record stays outside the group, before it (it is a canonical shape)
    expect(text.indexOf("abbrev Record_CondLeaf")).toBeLessThan(text.indexOf("mutual"))
    expect(text.indexOf("\nend\n")).toBeLessThan(text.indexOf("def Union_Cond.tsTag"))
    expect(text).toContain("def Union_Cond.tsAs_Rules : TsLeanCorpus.M.Union_Cond → Option TsLeanCorpus.M.Record_CondRules\n  | .Rules v => some v\n  | _ => none")
    expect(text).not.toContain("TslValue")
  })

  it("an acyclic union is an inductive without a mutual block", () => {
    const flag = record(P, "FlagOn", [["level", NUM]])
    const off = record(P, "FlagOff", [])
    const text = typeText(mod(P, [union(P, "Flag", [["On", "FlagOn"], ["Off", "FlagOff"]]), flag, off]))
    expect(text).not.toContain("mutual")
    expect(text).toContain("inductive Union_Flag where\n  | On (v : TsLeanCorpus.M.Record_FlagOn)\n  | Off (v : TsLeanCorpus.M.Record_FlagOff)")
    expect(text.indexOf("Record_FlagOn")).toBeLessThan(text.indexOf("inductive Union_Flag"))
  })

  it("a record that mentions a union is nominal (never a shared Shape_); a record without one is still shared", () => {
    const m = mod(P, [condLeaf, condNot, condRules, weighted, cond])
    const shapes = collectShapes([m], scopeNames({})).map((s) => s.lines.join("\n"))
    expect(shapes.some((s) => s.includes("Union_Cond") || s.includes("TslValue"))).toBe(false)
    expect(shapes).toHaveLength(1) // only CondLeaf { ok } is canonical
    expect(typeText(m)).toContain("abbrev Record_CondLeaf := TsLeanCorpus.Shapes.Shape_ok_")
  })

  it("everything outside a group that it mentions is emitted before the group", () => {
    const tagged = record(P, "Tagged", [["node", NODE], ["mode", { k: "ref", decl: `t:${P}#Mode` } as TsirType]])
    const mode = { k: "enum", id: `t:${P}#Mode`, name: "Mode", members: ["a", "b"] } as TsirTypeDecl
    const text = typeText(mod(P, [tagged, node, mode]))
    expect(text.indexOf("abbrev Enum_Mode")).toBeLessThan(text.indexOf("structure Record_Tagged"))
    expect(text.indexOf("structure Record_Node")).toBeLessThan(text.indexOf("structure Record_Tagged"))
  })
})

describe("unions in expressions (T-P0-29)", () => {
  const m = mod(P, [condLeaf, condNot, condRules, weighted, cond])
  const decls = declsOf(m)
  const ctx = () => {
    let n = 0
    return { fresh: (b: string) => `${b}_${++n}`, decls, locals: new Map<string, TsirType>([["l:c", COND]]) }
  }

  it("the tag of a union value is its tag function; a test compares it with the literal", () => {
    const test = e({ k: "typeTest", op: "tagEq", value: "Rules", arg: e({ k: "var", ref: "l:c" }, COND) }, { k: "bool" })
    expect(print(emitExpr(test, ctx()).doc)).toBe('((TsLeanCorpus.M.Union_Cond.tsTag c) == (TsLean.JsString.ofUtf16 "Rules"))')
    const tag = e({ k: "field", name: "_tag", optionalChain: false, obj: e({ k: "var", ref: "l:c" }, COND) }, STR)
    expect(print(emitExpr(tag, ctx()).doc)).toBe("(TsLeanCorpus.M.Union_Cond.tsTag c)")
  })

  it("a union local read at one of its variants is narrowed through the checked extractor", () => {
    const rulesOf = e({ k: "field", name: "rules", optionalChain: false, obj: e({ k: "var", ref: "l:c" }, ref(P, "CondRules")) }, { k: "array", elem: ref(P, "Weighted"), readonly: true })
    const emitted = emitExpr(rulesOf, ctx())
    expect(emitted.bindings).toEqual(["let c_Rules_1 ← (TsLeanCorpus.M.Union_Cond.tsAs_Rules c).getDM (TsLean.failModel TsLean.ModelError.unsupported)"])
    expect(print(emitted.doc)).toBe("c_Rules_1.rules")
  })

  it("a variant record returned where the union is expected is wrapped in its constructor, and so are array elements", () => {
    const body = [{ k: "return", value: e({ k: "object", decl: `t:${P}#CondLeaf`, fields: [{ name: "_tag", value: e({ k: "lit", value: "Leaf" }, STR) }, { name: "ok", value: e({ k: "lit", value: true }, { k: "bool" }) }] }, ref(P, "CondLeaf")) }]
    const text = funText(mod(P, m.types, [fn(P, "leaf", [], COND, body)]))
    expect(text).toContain("return (TsLeanCorpus.M.Union_Cond.Leaf ({ ok := true } : TsLeanCorpus.M.Record_CondLeaf))")
    const many = [{ k: "return", value: e({ k: "array", items: [{ k: "item", value: e({ k: "var", ref: "l:v" }, ref(P, "CondLeaf")) }] }, { k: "array", elem: ref(P, "CondLeaf"), readonly: false }) }]
    const arrays = funText(mod(P, m.types, [fn(P, "many", [["v", ref(P, "CondLeaf")]], { k: "array", elem: COND, readonly: true } as TsirType, many)]))
    expect(arrays).toContain("(_root_.List.map (fun x => (TsLeanCorpus.M.Union_Cond.Leaf x)) ")
  })

  it("a record built where a differently declared record of the same fields is expected is rebuilt field by field", () => {
    const anon = record(P, "AnonWeighted", [["condition", COND], ["weight", NUM]])
    const both = [...m.types, anon]
    const value = e({ k: "object", decl: `t:${P}#AnonWeighted`, fields: [{ name: "condition", value: e({ k: "var", ref: "l:c" }, COND) }, { name: "weight", value: e({ k: "lit", value: 1 }) }] }, ref(P, "AnonWeighted"))
    const text = funText(mod(P, both, [fn(P, "weigh", [["c", COND]], ref(P, "Weighted"), [{ k: "return", value: value }])]))
    expect(text).toContain("(let x := ({ condition := c, weight := (TsLean.JsNum.int 1) } : TsLeanCorpus.M.Record_AnonWeighted); ({ condition := x.condition, weight := x.weight } : TsLeanCorpus.M.Record_Weighted))")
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
    const text = funText(mod(P, [], [fn(P, "f", [], NUM, branchOnly)]))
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
  const call = (model: string, type: TsirType) => e({ k: "libCall", model, receiver: kids, args: [lambda] }, type)

  it("map, filter, some and every apply the callback first and the receiver last", () => {
    const m = mod(P, [node], [fn(P, "names", [["t", NODE]], listOfStr, [{ k: "return", value: call("lib:es/ReadonlyArray#prototype.map", listOfStr) }])])
    expect(funText(m)).toContain("TsLean.Array.mapM (fun (r : TsLeanCorpus.M.Record_Node) => do")
    expect(funText(m)).toMatch(/\) t\.kids\n/)
    for (const [model, fnName] of [["filter", "filterM"], ["some", "someM"], ["every", "everyM"]] as const) {
      const one = mod(P, [node], [fn(P, "f", [["t", NODE]], model === "filter" ? listOfStr : { k: "bool" }, [{ k: "return", value: call(`lib:es/Array#prototype.${model}`, model === "filter" ? listOfStr : { k: "bool" }) }])])
      expect(funText(one)).toContain(`TsLean.Array.${fnName} (fun`)
    }
  })

  it("flat is the pure receiver-only facade", () => {
    const nested = { k: "array", elem: listOfStr, readonly: true } as TsirType
    const flat = e({ k: "libCall", model: "lib:es/ReadonlyArray#prototype.flat", receiver: e({ k: "var", ref: "l:xs" }, nested), args: [] }, listOfStr)
    expect(print(emitExpr(flat, { fresh: (b: string) => b }).doc)).toBe("(TsLean.Array.flat xs)")
  })
})

describe("every library call of the corpus has a facade row (T-P0-29)", () => {
  it("no libCall model of a golden is emitted as a name the facade does not define", () => {
    const dir = join(REPO, "fixtures/golden/tsir")
    const models = new Set<string>()
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "libCall" && typeof node["model"] === "string") models.add(node["model"])
      for (const key of Object.keys(node)) walk(node[key])
    }
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsir.json"))) walk(JSON.parse(readFileSync(join(dir, file), "utf8")))
    expect(models.size).toBeGreaterThan(3)
    const known = new Set([...LIB_CALL_MODELS, "lib:es/Map#constructor", "lib:es/Set#constructor"])
    expect([...models].filter((m) => !known.has(m)).sort()).toEqual([])
  })
})

// ---- the real compiler ------------------------------------------------------

async function lean(text: string): Promise<{ readonly status: number | null; readonly output: string }> {
  const dir = mkdtempSync(join(tmpdir(), "recursive-"))
  const file = join(dir, "Probe.lean")
  writeFileSync(file, text)
  try {
    const cp = (await import("node:child_process")) as unknown as {
      spawnSync: (cmd: string, args: readonly string[], opts: { readonly encoding: "utf8"; readonly cwd: string; readonly timeout: number }) => { readonly status: number | null; readonly stdout: string; readonly stderr: string }
    }
    const lake = join(((process as unknown as { env?: { HOME?: string } }).env?.HOME) ?? "", ".elan/bin/lake")
    const build = cp.spawnSync(lake, ["build", "TsLean"], { encoding: "utf8", cwd: REPO, timeout: 240000 })
    expect(build.status).toBe(0)
    const run = cp.spawnSync(lake, ["env", "lean", file], { encoding: "utf8", cwd: REPO, timeout: 200000 })
    return { status: run.status, output: `${run.stdout}${run.stderr}` }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const golden = (name: string): TsirModule => JSON.parse(readFileSync(join(REPO, `fixtures/golden/tsir/apps__${name}.tsir.json`), "utf8")) as TsirModule

function moduleText(m: TsirModule): string[] {
  const decls = declsOf(m)
  let counter = 0
  const ctx = { fresh: (b: string) => `${b}_${++counter}`, decls, modulePath: m.path, fnSigs: new Map(m.functions.map((f) => [f.name, { params: f.params.map((p) => p.type), result: f.result }])) }
  const prefix = namespacePrefix(m.path)
  return [`namespace ${prefix}`, ...emitTypeDecls(m, decls), ...emitFunctions(m, ctx), `end ${prefix}`]
}

const EXTERNALS = readFileSync(join(REPO, "lean/TsLeanCorpus/External.lean"), "utf8").split("\n").filter((l) => !l.startsWith("import ")).join("\n")
const HEADER = (modules: readonly TsirModule[]) =>
  `import TsLean\nimport TsLean.Value\nopen TsLean\n${renderShapesFile(collectShapes(modules, scopeNames({})), scopeNames({})).split("\n").filter((l) => !l.startsWith("import ")).join("\n")}\n${EXTERNALS}`

const S = 'def s (x : String) : JsString := JsString.ofUtf16 x\ndef okOf {α : Type} (r : Option (Except (JsFault TslValue) α)) : Option α :=\n  match r with\n  | some (Except.ok v) => some v\n  | _ => none'

/** Values are built by hand, functions are the emitted ones, and every result
 * is asserted with `#guard`: a `partial_fixpoint` function over a recursive
 * type evaluates, and it computes what the TypeScript computes. */
const GUARDS = `
${S}
open TsLeanCorpus.Apps.RolePermissions in
#guard (flattenPermissions (ε := Empty) ⟨s "c", [s "r"], [⟨s "p", [s "w"], [⟨s "g", [s "x"], []⟩]⟩, ⟨s "q", [s "y"], []⟩]⟩).run
  = some (.ok [s "r", s "w", s "x", s "y"])
open TsLeanCorpus.Apps.RolePermissions in
#guard (roleNames (ε := Empty) ⟨s "c", [s "r"], [⟨s "p", [s "w"], [⟨s "g", [s "x"], []⟩]⟩]⟩).run
  = some (.ok [s "g", s "p", s "c"])
open TsLeanCorpus.Apps.PolicyTrees in
#guard (evalChain (ε := Empty) (some ⟨s "Gte", .int 3, some ⟨s "Lt", .int 10, none⟩⟩) (.int 5)).run = some (.ok true)
open TsLeanCorpus.Apps.PolicyTrees in
#guard (evalChain (ε := Empty) (some ⟨s "Gte", .int 30, some ⟨s "Lt", .int 1, none⟩⟩) (.int 5)).run = some (.ok false)
open TsLeanCorpus.Apps.PolicyTrees in
#guard (evalChain (ε := Empty) none (.int 5)).run = some (.ok false)
open TsLeanCorpus.Apps.RulePolicyMutual in
#guard (ruleCount (ε := Empty) (Union_Policy.Rules ⟨[⟨Union_Policy.HasRole ⟨s "a"⟩, s "Permit"⟩, ⟨Union_Policy.Not ⟨Union_Policy.HasRole ⟨s "b"⟩⟩, s "Deny"⟩]⟩)).run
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
def allOf (ps : List Union_Policy) (f : String) : Union_Policy := Union_Policy.AllOf ⟨ps, s f⟩
def anyOf (ps : List Union_Policy) (f : String) : Union_Policy := Union_Policy.AnyOf ⟨ps, s f⟩
#guard (sim (leafR "a")).run = some (.ok (s "R:a"))
#guard (sim (allOf [allOf [leafR "a", leafR "b"] "Union", leafP "p"] "Union")).run = some (.ok (s "AllOf[R:a,R:b,P:p]Union"))
#guard (sim (allOf [allOf [leafR "a", leafR "b"] "Intersection", leafP "p"] "Union")).run = some (.ok (s "AllOf[AllOf[R:a,R:b]Intersection,P:p]Union"))
#guard (sim (allOf [leafR "a"] "Union")).run = some (.ok (s "R:a"))
#guard (sim (anyOf [anyOf [leafR "a", leafR "b"] "First", leafR "c"] "First")).run = some (.ok (s "AnyOf[R:a,R:b,R:c]First"))
#guard (sim (anyOf [anyOf [leafR "a"] "Union"] "Union")).run = some (.ok (s "R:a"))
#guard (sim (Union_Policy.Not ⟨allOf [allOf [leafR "a", leafR "b"] "Union"] "Union"⟩)).run = some (.ok (s "Not(AllOf[R:a,R:b]Union)"))
#guard (sim (Union_Policy.Rules ⟨[⟨allOf [leafR "a"] "Union", s "Allow"⟩, ⟨leafR "b", s "Deny"⟩], s "DenyOverrides"⟩)).run
  = some (.ok (s "Rules[R:a=Allow,R:b=Deny]DenyOverrides"))
#guard (sim (Union_Policy.Labeled ⟨s "L", Union_Policy.Obliged ⟨s "log", anyOf [allOf [leafR "a", allOf [leafR "b", leafR "c"] "Union"] "Union"] "Union"⟩⟩)).run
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
    expect(text).toContain("inductive Union_Policy")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the same Policy/Rule group without its mutual block is rejected (the group is forced)", { timeout: 400000 }, async () => {
    const mods = ["rule-policy-mutual"].map(golden)
    const text = `${HEADER(mods)}\n${mods.flatMap(moduleText).join("\n")}`.replace(/^mutual$/m, "").replace(/^end$/m, "")
    const result = await lean(text)
    expect(result.status).not.toBe(0)
    expect(result.output).toMatch(/Unknown identifier|unknown identifier|unknown constant/i)
  })

  it("control: Lean rejects a recursive record through a function-typed field (why TSL-E109 covers functions)", { timeout: 400000 }, async () => {
    const result = await lean("import TsLean\nopen TsLean\nstructure R where\n  next : JsNum → JsResult Unit R\n")
    expect(result.status).not.toBe(0)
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
