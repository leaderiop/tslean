import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { moduleDependencies, translateModules } from "../src/emit.ts"
import { callGraph, errorTypeName, programFacts, throwingFunctions } from "../src/funs.ts"
import { namespacePrefix } from "../src/layout.ts"
import { oracleTable } from "../src/oracle.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/** T-P2-55: every reference the translator emits to a declaration names it
 * by its owning module's namespace, and the module imports that module.
 *
 * Before, a reference to a constant was the bare name: Lean resolved it from
 * the namespace it was written in, so `import { LIMIT as A_LIMIT }` read next
 * to a local `export const LIMIT = 3` elaborated to the local one (JS 64,
 * Lean 3, verify passing: a theorem would be PROVEN about the wrong model),
 * and a module nested under another's namespace read the enclosing module's
 * constant (`a/inner.ts`: JS 2n + 3, Lean 2n + 64). The fixture puts every
 * cross-module reference next to a same-named declaration; each answer is
 * checked against a FRESH Node run in the real Lean compiler. */

const DIR = "packages/translate/test/fixtures/cross-module-ref"
const A = `${DIR}/a.ts`
const B = `${DIR}/b.ts`
const INNER = `${DIR}/a/inner.ts`
const CYCLE_A = `${DIR}/cycle-a.ts`
const CYCLE_B = `${DIR}/cycle-b.ts`

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

async function fixture(): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status !== "extracted")).toEqual([])
  return program.modules
}

/** The modules' Lean text in one file, each module after the ones it imports. */
function programText(modules: readonly TsirModule[]): string {
  const translation = translateModules(modules, { root: DEFAULT_LEAN_ROOT })
  const byPath = new Map(translation.modules.map((t) => [t.module.path as string, t]))
  const done = new Set<string>()
  const out: string[] = []
  const visit = (path: string): void => {
    if (done.has(path)) return
    done.add(path)
    const t = byPath.get(path)!
    for (const d of t.dependencies) visit(d)
    out.push(...t.files.map((f) => f.content))
  }
  for (const path of [...byPath.keys()].sort()) visit(path)
  return `${HEADER(modules)}\n${out.join("\n")}`
}

interface Row {
  readonly module: string
  readonly name: string
  readonly args: readonly number[]
}

const ROWS: readonly Row[] = [
  { module: B, name: "OTHER", args: [] },
  { module: B, name: "LIMIT", args: [] },
  { module: B, name: "useA", args: [1] },
  { module: B, name: "viaA", args: [5] },
  { module: B, name: "viaB", args: [5] },
  { module: B, name: "useChecked", args: [1] },
  { module: B, name: "useChecked", args: [-1] },
  { module: B, name: "useSeven", args: [] },
  { module: INNER, name: "inner", args: [5] },
  { module: CYCLE_A, name: "standalone", args: [2] },
  { module: CYCLE_B, name: "own", args: [4] },
]

async function nodeAnswer(row: Row): Promise<number | "throws"> {
  const exports = (await import(pathToFileURL(join(REPO, row.module)).href)) as Record<string, unknown>
  const value = exports[row.name]
  if (typeof value !== "function") return value as number
  try {
    return (value as (...xs: number[]) => number)(...row.args)
  } catch {
    return "throws"
  }
}

describe("references across modules are qualified and imported (T-P2-55)", () => {
  it("every answer agrees with Node in the real Lean compiler, where the bare names answered 3 and 2n + 64", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const facts = programFacts(modules)
    const guards: string[] = []
    for (const row of ROWS) {
      const node = await nodeAnswer(row)
      const mod = modules.find((m) => m.path === row.module)!
      const qualified = `${namespacePrefix(row.module)}.${row.name}`
      const fn = mod.functions.find((f) => f.name === row.name)
      if (fn === undefined) {
        guards.push(`-- ${row.name} — Node: ${node}\n#guard ${qualified} == ${num(node as number)}`)
        continue
      }
      const decls = new Map(mod.types.map((d) => [d.id as string, d]))
      const generic = errorTypeName(fn, decls, throwingFunctions(mod, facts)) === null
      const call = `(${qualified}${generic ? " (ε := Empty)" : ""}${row.args.map((a) => ` ${num(a)}`).join("")})`
      const ok = node === "throws" ? "| some (.error _) => true" : `| some (.ok v) => decide (v = ${num(node)})`
      guards.push(`-- ${row.name}(${row.args.join(", ")}) — Node: ${node}\n#guard (match ${call}.run with ${ok} | _ => false)`)
    }
    const a = namespacePrefix(A)
    const b = namespacePrefix(B)
    // The kernel's view: OTHER IS a.ts's LIMIT, and not b.ts's.
    const kernel = [`example : ${b}.OTHER = ${a}.LIMIT := rfl`, `example : ${b}.OTHER ≠ ${b}.LIMIT := by decide`]
    const result = await lean(`${programText(modules)}\n${guards.join("\n")}\n${kernel.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the probe rejects the answers the bare names gave (OTHER = 3, inner 5 = 74)", { timeout: 600000 }, async () => {
    const modules = await fixture()
    for (const wrong of [
      `#guard ${namespacePrefix(B)}.OTHER == ${num(3)}`,
      `#guard (match (${namespacePrefix(INNER)}.inner (ε := Empty) ${num(5)}).run with | some (.ok v) => decide (v = ${num(74)}) | _ => false)`,
      `example : ${namespacePrefix(B)}.OTHER = ${namespacePrefix(B)}.LIMIT := rfl`,
    ]) {
      const result = await lean(`${programText(modules)}\n${wrong}\n`)
      expect(result.status, wrong).not.toBe(0)
    }
  })

  it("names every declaration of another module qualified, and imports every module it names, a constant read included", async () => {
    const modules = await fixture()
    const translation = translateModules(modules, { root: DEFAULT_LEAN_ROOT })
    const text = (path: string): string => translation.modules.find((t) => t.module.path === path)!.files.map((f) => f.content).join("\n")
    const a = namespacePrefix(A)
    const b = namespacePrefix(B)
    expect(text(B)).toContain(`def OTHER : TsLean.JsNum := ${a}.LIMIT`)
    expect(text(B)).toContain(`TsLean.JsNum.add n ${a}.LIMIT`)
    expect(text(B)).toContain(`${a}.twice n`)
    expect(text(B)).toContain(`${b}.twice n`)
    expect(text(B)).toContain(`${b}.callThunk (fun () => ${a}.seven)`)
    expect(text(INNER)).toContain(`TsLean.JsNum.add twice_1 ${b}.LIMIT`)
    // No bare reference to a module declaration is left.
    expect(text(B).replace("def LIMIT ", "")).not.toMatch(/[ (]LIMIT\b/)
    const deps = new Map(translation.modules.map((t) => [t.module.path, t.dependencies]))
    expect(deps.get(B)).toEqual([A])
    // `inner` only READS b.ts's constant: before, only calls were followed.
    expect(deps.get(INNER)).toEqual([A, B])
    // A string literal spelled like an id (`"v:c.ts#LIMIT"`) is not a reference.
    expect(moduleDependencies(modules.find((m) => m.path === B)!)).toEqual([A])
  })

  it("another module's same-named function is not an edge of the call graph (no spurious recursion)", async () => {
    const modules = await fixture()
    const b = modules.find((m) => m.path === B)!
    expect(callGraph(b).get("viaA")).toEqual([])
    expect(callGraph(b).get("viaB")).toEqual(["twice"])
    expect(translateModules(modules, { root: DEFAULT_LEAN_ROOT }).modules.find((t) => t.module.path === B)!.files[1]!.content).not.toContain("partial_fixpoint")
  })

  it("closes throwers across modules: a caller of another module's thrower throws", async () => {
    const modules = await fixture()
    const facts = programFacts(modules)
    const b = modules.find((m) => m.path === B)!
    expect([...throwingFunctions(b, facts)]).toEqual(["useChecked"])
    expect([...facts.throwers].filter((id) => id.startsWith(`v:${DIR}/`)).sort()).toEqual([`v:${A}#checked`, `v:${B}#useChecked`])
  })

  it("refuses a use of another module's refused declaration (TSL-E507), in the Lean text and the oracle", async () => {
    const modules = await fixture()
    const facts = programFacts(modules)
    expect(facts.refusals.get(`v:${A}#BAD`)?.code).toBe("TSL-E502")
    expect(facts.refusals.get(`v:${B}#USES_BAD`)).toEqual({ code: "TSL-E507", detail: `uses BAD of ${A}, which the translator refused (TSL-E502)` })
    const text = translateModules(modules, { root: DEFAULT_LEAN_ROOT }).modules.find((t) => t.module.path === B)!.files[1]!.content
    expect(text).toContain(`-- TSL-E507: constant USES_BAD: uses BAD of ${A}, which the translator refused (TSL-E502)`)
    expect(text).not.toContain("def USES_BAD")
    const entry = oracleTable(modules, DEFAULT_LEAN_ROOT).find((e) => e.key === `v:${B}#USES_BAD`)!
    expect(entry.refused).toContain("TSL-E507")
  })

  it("refuses every reference between the modules of an import cycle (TSL-E511), and the users of those, and imports stay acyclic", async () => {
    const modules = await fixture()
    const facts = programFacts(modules)
    const cycle = `modules ${CYCLE_A}, ${CYCLE_B} import one another, and a Lean import cannot be cyclic`
    expect(facts.refusals.get(`v:${CYCLE_A}#f`)).toEqual({ code: "TSL-E511", detail: `mentions g of ${CYCLE_B}: ${cycle}` })
    expect(facts.refusals.get(`v:${CYCLE_B}#g`)).toEqual({ code: "TSL-E511", detail: `mentions f of ${CYCLE_A}: ${cycle}` })
    expect(facts.refusals.get(`v:${CYCLE_B}#readK`)).toEqual({ code: "TSL-E511", detail: `mentions K of ${CYCLE_A}: ${cycle}` })
    expect(facts.refusals.get(`v:${CYCLE_B}#viaG`)).toEqual({ code: "TSL-E507", detail: "uses g, which the translator refused (TSL-E511)" })
    for (const kept of [`v:${CYCLE_A}#K`, `v:${CYCLE_A}#standalone`, `v:${CYCLE_B}#own`]) expect(facts.refusals.has(kept), kept).toBe(false)
    const translation = translateModules(modules, { root: DEFAULT_LEAN_ROOT })
    expect(translation.cycles).toEqual([])
    const deps = new Map(translation.modules.map((t) => [t.module.path, t.dependencies]))
    expect(deps.get(CYCLE_A)).toEqual([])
    expect(deps.get(CYCLE_B)).toEqual([])
    // Without the refusals, each mentions the other.
    expect(moduleDependencies(modules.find((m) => m.path === CYCLE_A)!)).toEqual([CYCLE_B])
    expect(moduleDependencies(modules.find((m) => m.path === CYCLE_B)!)).toEqual([CYCLE_A])
  })

  it("is independent of the order the modules come in", async () => {
    const modules = await fixture()
    const forward = translateModules(modules, { root: DEFAULT_LEAN_ROOT }).modules.map((t) => [t.module.path, { files: t.files, dependencies: t.dependencies }] as const)
    const backward = translateModules([...modules].reverse(), { root: DEFAULT_LEAN_ROOT }).modules.map((t) => [t.module.path, { files: t.files, dependencies: t.dependencies }] as const)
    expect(new Map(backward)).toEqual(new Map(forward))
  })
})

/* ------------------------------------------------------------------ *
 * Types. The front-end synthesizes the types a module uses in the module,
 * so these references come from TSIR written by hand: a function of tb.ts
 * whose parameter is ta.ts's union, next to tb.ts's own union `U`.
 * ------------------------------------------------------------------ */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "x.ts", start: 0, end: 0, line: 1, column: 1 }
const TA = "apps/ta.ts"
const TB = "apps/tb.ts"
const ref = (path: string, name: string): TsirType => ({ k: "ref", decl: `t:${path}#${name}` }) as TsirType
const record = (path: string, name: string): TsirTypeDecl => ({ k: "record", id: `t:${path}#${name}`, name, fields: [{ name: "n", type: NUM, optional: false }], exact: true }) as TsirTypeDecl
const union = (path: string, tags: readonly [string, string][]): TsirTypeDecl =>
  ({ k: "union", id: `t:${path}#U`, name: "U", tagField: "_tag", variants: tags.map(([tag, rec]) => ({ tag, record: `t:${path}#${rec}` })) }) as TsirTypeDecl
const e = (k: Record<string, unknown>, type: TsirType) => ({ type, span: SPAN, ...k })
function fn(path: string, name: string, params: [string, TsirType][], result: TsirType, body: readonly unknown[]) {
  return {
    id: `v:${path}#${name}`, name, exported: true, typeParams: [],
    params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result, throws: null,
    effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span: SPAN, specs: null,
  } as unknown as TsirModule["functions"][number]
}
const mod = (path: string, types: readonly TsirTypeDecl[], functions: TsirModule["functions"] = []): TsirModule =>
  ({ path, types, functions, constants: [], externals: [], assumptions: [] }) as unknown as TsirModule

describe("type references across modules are qualified and imported (T-P2-55)", () => {
  const ta = mod(TA, [record(TA, "V1"), record(TA, "V2"), union(TA, [["V1", "V1"], ["V2", "V2"]])])
  const U = ref(TA, "U")
  const tagOf = fn(TB, "tagOf", [["u", U]], STR, [{ k: "return", value: e({ k: "field", name: "_tag", optionalChain: false, obj: e({ k: "var", ref: "l:u" }, U) }, STR) }])
  const mk = fn(TB, "mk", [], U, [{ k: "return", value: e({ k: "object", decl: `t:${TA}#V2`, fields: [{ name: "_tag", value: e({ k: "lit", value: "V2" }, STR) }, { name: "n", value: e({ k: "lit", value: 1 }, NUM) }] }, ref(TA, "V2")) }])
  // tb.ts declares its own `U`, spelled the same, with other tags.
  const tb = mod(TB, [record(TB, "W1"), record(TB, "W2"), union(TB, [["W1", "W1"], ["W2", "W2"]])], [tagOf, mk])

  it("emits another module's union, its constructor and its tag function qualified, and imports the module", () => {
    const translation = translateModules([ta, tb], { root: DEFAULT_LEAN_ROOT })
    const text = translation.modules.find((t) => t.module.path === TB)!.files[1]!.content
    expect(text).toContain("def tagOf {ε : Type} (u : TsLeanCorpus.Apps.Ta.Union_U) : TsLean.JsResult ε TsLean.JsString :=")
    expect(text).toContain("return (TsLeanCorpus.Apps.Ta.Union_U.tsTag u)")
    expect(text).toContain("return (TsLeanCorpus.Apps.Ta.Union_U.V2 ({ n := (TsLean.JsNum.int 1) } : TsLeanCorpus.Apps.Ta.Record_V2))")
    expect(translation.modules.find((t) => t.module.path === TB)!.dependencies).toEqual([TA])
  })

  it("elaborates to ta.ts's union, never tb.ts's `U`, in the real Lean compiler", { timeout: 400000 }, async () => {
    const translation = translateModules([ta, tb], { root: DEFAULT_LEAN_ROOT })
    const text = [ta, tb].map((m) => translation.modules.find((t) => t.module.path === m.path)!.files.map((f) => f.content).join("\n")).join("\n")
    const checks = [
      "example : (TsLeanCorpus.Apps.Tb.tagOf : TsLeanCorpus.Apps.Ta.Union_U → TsLean.JsResult Empty TsLean.JsString) = TsLeanCorpus.Apps.Tb.tagOf := rfl",
      `example : (TsLeanCorpus.Apps.Tb.tagOf (ε := Empty) (TsLeanCorpus.Apps.Ta.Union_U.V1 ⟨TsLean.JsNum.int 1⟩)).run = some (.ok (TsLean.JsString.ofUtf16 "V1")) := rfl`,
      `example : (TsLeanCorpus.Apps.Tb.mk (ε := Empty)).run = some (.ok (TsLeanCorpus.Apps.Ta.Union_U.V2 ⟨TsLean.JsNum.int 1⟩)) := rfl`,
    ]
    const result = await lean(`${HEADER([ta, tb])}\n${text}\n${checks.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("an import cycle through type declarations alone cannot be broken by refusing a declaration: it is reported", () => {
    const ca = mod("apps/ca.ts", [{ k: "record", id: "t:apps/ca.ts#P", name: "P", fields: [{ name: "q", type: { k: "option", some: ref("apps/cb.ts", "Q"), none: "undef" }, optional: false }], exact: true } as TsirTypeDecl])
    const cb = mod("apps/cb.ts", [{ k: "record", id: "t:apps/cb.ts#Q", name: "Q", fields: [{ name: "p", type: { k: "option", some: ref("apps/ca.ts", "P"), none: "undef" }, optional: false }], exact: true } as TsirTypeDecl])
    expect(translateModules([ca, cb], { root: DEFAULT_LEAN_ROOT }).cycles).toEqual([["apps/ca.ts", "apps/cb.ts"]])
  })
})

/* ------------------------------------------------------------------ *
 * The other direction (T-P2-55 review): Lean core names the translator
 * writes qualified — `Option.map`, `Option.bind` (optional chaining),
 * `List.map` (a set built from an array), `List.filterMap` (iterating a
 * set), `Int.repr` (a bigint in a template string). Lean resolves a written
 * `Option.map` inside the namespaces enclosing it FIRST, so a sibling module
 * `option.ts` (`<Parent>.Option`) declaring `map` captured it: the module
 * failed to build. They are written `_root_.`-qualified.
 * ------------------------------------------------------------------ */

const CORE = `${DIR}/core-heads`
const USE = `${CORE}/use.ts`

describe("Lean core names are never captured by a module named like their namespace (T-P2-55 review)", () => {
  async function coreFixture(): Promise<readonly TsirModule[]> {
    const { program, outcomes } = await extractProgram(`${CORE}/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    return program.modules
  }

  it("writes every Lean core head `_root_.`-qualified", async () => {
    const modules = await coreFixture()
    const text = translateModules(modules, { root: DEFAULT_LEAN_ROOT }).modules.find((t) => t.module.path === USE)!.files[1]!.content
    for (const head of ["Option.map", "Option.bind", "List.map", "List.filterMap", "Int.repr"]) {
      expect(text, head).toContain(`_root_.${head} `)
      expect(text.replaceAll(`_root_.${head} `, ""), head).not.toContain(`${head} `)
    }
  })

  it("agrees with Node in the real Lean compiler next to sibling modules Option, List and Int", { timeout: 600000 }, async () => {
    const modules = await coreFixture()
    const exports = (await import(pathToFileURL(join(REPO, USE)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const use = namespacePrefix(USE)
    const rec = (x: number, y?: number): string => `(some ({ x := ${num(x)}, y := ${y === undefined ? "none" : `(some ${num(y)})`} } : ${use}.Record_P))`
    const rows: readonly [string, string, unknown][] = [
      [`${use}.getX (ε := Empty) ${rec(5)}`, "num", exports.getX!({ x: 5 })],
      [`${use}.getX (ε := Empty) none`, "num", exports.getX!(undefined)],
      [`${use}.getY (ε := Empty) ${rec(5, 7)}`, "num", exports.getY!({ x: 5, y: 7 })],
      [`${use}.getY (ε := Empty) ${rec(5)}`, "num", exports.getY!({ x: 5 })],
      [`${use}.setSum (ε := Empty) [${num(1)}, ${num(2)}, ${num(2)}]`, "num", exports.setSum!([1, 2, 2])],
      [`${use}.big (ε := Empty) 12`, "str", exports.big!(12n)],
      [`${use}.rootLocal (ε := Empty) ${rec(5)}`, "num", exports.rootLocal!({ x: 5 })],
    ]
    expect(rows.map(([, , v]) => v)).toEqual([6, 1, 8, 1, 103, "12!", 6])
    const guards = rows.map(([call, kind, v]) => {
      const expected = kind === "num" ? num(v as number) : `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
      return `#guard (match (${call}).run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
    })
    const result = await lean(`${programText(modules)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
