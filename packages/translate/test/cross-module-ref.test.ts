import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { idModule, idName } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { indexProgram } from "../src/program.ts"
import { besideDeclarations, capturableNames, capturableTypeNames, freeNames } from "./support/core-heads.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { ENDS, numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)
const prefix = (path: string): string => namespacePrefix(path, DEFAULT_LEAN_ROOT)
const translateAll = (modules: readonly TsirModule[]): Translation => translate(modules, { root: DEFAULT_LEAN_ROOT })
/** The module's file without its import header. */
const fileOf = (translation: Translation, path: string): string => translation.files[translation.modules.get(path)!.file]!
/** The modules a module's Lean text imports: the Lean module names beyond TsLean, TsLean.Value, External and Shapes, as TS paths. */
const importedPaths = (translation: Translation, path: string): readonly string[] => {
  const byLean = new Map([...translation.modules.values()].map((m) => [m.lean, m.path]))
  return translation.modules.get(path)!.imports.flatMap((i) => (byLean.has(i) ? [byLean.get(i)!] : []))
}
/** The modules a module's declarations mention, whatever the translator refuses (the reference graph alone). */
const mentionedModules = (modules: readonly TsirModule[], path: string): readonly string[] => {
  const index = indexProgram(modules)
  const m = modules.find((x) => x.path === path)!
  const owners = new Set<string>()
  for (const d of [...m.types, ...m.constants, ...m.functions]) {
    for (const r of index.references(d.id as string)) {
      const owner = idModule(r.target)
      if (owner !== undefined && owner !== path) owners.add(owner)
    }
  }
  return [...owners].sort()
}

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


async function fixture(): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status !== "extracted")).toEqual([])
  return program.modules
}

/** The modules' Lean text in one file, each module after the ones it imports. */
function programText(modules: readonly TsirModule[]): string {
  const translation = translateAll(modules)
  const done = new Set<string>()
  const out: string[] = []
  const visit = (path: string): void => {
    if (done.has(path)) return
    done.add(path)
    for (const d of importedPaths(translation, path)) visit(d)
    const file = fileOf(translation, path)
    out.push(file.slice(file.indexOf("namespace ")))
  }
  for (const path of [...translation.modules.keys()].sort()) visit(path)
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
    const translation = translateAll(modules)
    const guards: string[] = []
    for (const row of ROWS) {
      const node = await nodeAnswer(row)
      const mod = modules.find((m) => m.path === row.module)!
      const qualified = `${prefix(row.module)}.${row.name}`
      const fn = mod.functions.find((f) => f.name === row.name)
      if (fn === undefined) {
        guards.push(`-- ${row.name} — Node: ${node}\n#guard ${qualified} == ${numberTerm(node as number)}`)
        continue
      }
      const outcome = translation.declarations.get(fn.id as string)!
      const generic = outcome.status === "emitted" && outcome.errorType === "generic"
      const call = `(${qualified}${generic ? " (ε := Empty)" : ""}${row.args.map((a) => ` ${numberTerm(a)}`).join("")})`
      const ok = node === "throws" ? `| ${ENDS.throws()}` : `| some (.ok v) => decide (v = ${numberTerm(node)})`
      guards.push(`-- ${row.name}(${row.args.join(", ")}) — Node: ${node}\n#guard (match ${call}.run with ${ok} | _ => false)`)
    }
    const a = prefix(A)
    const b = prefix(B)
    // The kernel's view: OTHER IS a.ts's LIMIT, and not b.ts's.
    const kernel = [`example : ${b}.OTHER = ${a}.LIMIT := rfl`, `example : ${b}.OTHER ≠ ${b}.LIMIT := by decide`]
    const result = await lean(`${programText(modules)}\n${guards.join("\n")}\n${kernel.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: the probe rejects the answers the bare names gave (OTHER = 3, inner 5 = 74)", { timeout: 600000 }, async () => {
    const modules = await fixture()
    for (const wrong of [
      `#guard ${prefix(B)}.OTHER == ${numberTerm(3)}`,
      `#guard (match (${prefix(INNER)}.inner (ε := Empty) ${numberTerm(5)}).run with | some (.ok v) => decide (v = ${numberTerm(74)}) | _ => false)`,
      `example : ${prefix(B)}.OTHER = ${prefix(B)}.LIMIT := rfl`,
    ]) {
      const result = await lean(`${programText(modules)}\n${wrong}\n`)
      expectRejected(result, wrong.startsWith("example") ? "Type mismatch" : FALSE_GUARD, { about: wrong })
    }
  })

  it("names every declaration of another module qualified, and imports every module it names, a constant read included", async () => {
    const modules = await fixture()
    const translation = translateAll(modules)
    const text = (path: string): string => fileOf(translation, path)
    const a = prefix(A)
    const b = prefix(B)
    expect(text(B)).toContain(`def OTHER : TsLean.JsNum := ${a}.LIMIT`)
    expect(text(B)).toContain(`TsLean.JsNum.add n ${a}.LIMIT`)
    expect(text(B)).toContain(`${a}.twice n`)
    expect(text(B)).toContain(`${b}.twice n`)
    expect(text(B)).toContain(`${b}.callThunk (fun () => ${a}.seven)`)
    expect(text(INNER)).toContain(`TsLean.JsNum.add twice_1 ${b}.LIMIT`)
    // No bare reference to a module declaration is left.
    expect(text(B).replace("def LIMIT ", "")).not.toMatch(/[ (]LIMIT\b/)
    expect(importedPaths(translation, B)).toEqual([A])
    // `inner` only READS b.ts's constant: before, only calls were followed.
    expect(importedPaths(translation, INNER)).toEqual([A, B])
    // A string literal spelled like an id (`"v:c.ts#LIMIT"`) is not a reference.
    expect(mentionedModules(modules, B)).toEqual([A])
  })

  it("another module's same-named function is not an edge of the call graph (no spurious recursion)", async () => {
    const modules = await fixture()
    const b = modules.find((m) => m.path === B)!
    const index = indexProgram(modules)
    const callees = (name: string): string[] =>
      index.references(`v:${B}#${name}`).filter((r) => (r.edge === "call" || r.edge === "value") && r.target.startsWith(`v:${B}#`)).map((r) => idName(r.target))
    expect(b.functions.map((f) => f.name)).toContain("viaA")
    expect(callees("viaA")).toEqual([])
    expect(callees("viaB")).toEqual(["twice"])
    expect(fileOf(translateAll(modules), B)).not.toContain("partial_fixpoint")
  })

  it("closes throwers across modules: a caller of another module's thrower throws", async () => {
    const modules = await fixture()
    const translation = translateAll(modules)
    const b = modules.find((m) => m.path === B)!
    expect(b.functions.filter((f) => { const o = translation.declarations.get(f.id as string)!; return o.status === "emitted" && o.errorType !== "generic" }).map((f) => f.name)).toEqual(["useChecked"])
    expect([...indexProgram(modules).facts.throwers].filter((id) => id.startsWith(`v:${DIR}/`)).sort()).toEqual([`v:${A}#checked`, `v:${B}#useChecked`])
  })

  it("refuses a use of another module's refused declaration (TSL-E507), in the Lean text and the oracle", async () => {
    const modules = await fixture()
    const translation = translateAll(modules)
    const refusal = (id: string): { code: string; detail: string } | undefined => {
      const o = translation.declarations.get(id)
      return o?.status === "refused" ? { code: o.code, detail: o.detail } : undefined
    }
    expect(refusal(`v:${A}#BAD`)?.code).toBe("TSL-E502")
    expect(refusal(`v:${B}#USES_BAD`)).toEqual({ code: "TSL-E507", detail: `uses BAD of ${A}, which the translator refused (TSL-E502)` })
    const text = fileOf(translation, B)
    expect(text).toContain(`-- TSL-E507: constant USES_BAD: uses BAD of ${A}, which the translator refused (TSL-E502)`)
    expect(text).not.toContain("def USES_BAD")
    const entry = translation.oracle.find((e) => e.key === `v:${B}#USES_BAD`)!
    expect(entry.refused).toContain("TSL-E507")
  })

  it("refuses every reference between the modules of an import cycle (TSL-E511), and the users of those, and imports stay acyclic", async () => {
    const modules = await fixture()
    const translation = translateAll(modules)
    const refusal = (id: string): { code: string; detail: string } | undefined => {
      const o = translation.declarations.get(id)
      return o?.status === "refused" ? { code: o.code, detail: o.detail } : undefined
    }
    const cycle = `modules ${CYCLE_A}, ${CYCLE_B} import one another, and a Lean import cannot be cyclic`
    expect(refusal(`v:${CYCLE_A}#f`)).toEqual({ code: "TSL-E511", detail: `mentions g of ${CYCLE_B}: ${cycle}` })
    expect(refusal(`v:${CYCLE_B}#g`)).toEqual({ code: "TSL-E511", detail: `mentions f of ${CYCLE_A}: ${cycle}` })
    expect(refusal(`v:${CYCLE_B}#readK`)).toEqual({ code: "TSL-E511", detail: `mentions K of ${CYCLE_A}: ${cycle}` })
    expect(refusal(`v:${CYCLE_B}#viaG`)).toEqual({ code: "TSL-E507", detail: "uses g, which the translator refused (TSL-E511)" })
    for (const kept of [`v:${CYCLE_A}#K`, `v:${CYCLE_A}#standalone`, `v:${CYCLE_B}#own`]) expect(refusal(kept), kept).toBeUndefined()
    expect(translation.projectRefusals).toEqual([])
    expect(importedPaths(translation, CYCLE_A)).toEqual([])
    expect(importedPaths(translation, CYCLE_B)).toEqual([])
    // Without the refusals, each mentions the other.
    expect(mentionedModules(modules, CYCLE_A)).toEqual([CYCLE_B])
    expect(mentionedModules(modules, CYCLE_B)).toEqual([CYCLE_A])
  })

  it("is independent of the order the modules come in", async () => {
    const modules = await fixture()
    const forward = translateAll(modules)
    const backward = translateAll([...modules].reverse())
    expect(backward.files).toEqual(forward.files)
    expect(backward.modules).toEqual(forward.modules)
    expect(backward.declarations).toEqual(forward.declarations)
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
    const translation = translateAll([ta, tb])
    const text = fileOf(translation, TB)
    expect(text).toContain("def tagOf {ε : Type} (u : TsLeanCorpus.Apps.Ta.Union_U) : TsLean.JsResult ε TsLean.JsString :=")
    expect(text).toContain("return (TsLeanCorpus.Apps.Ta.Union_U.tsTag u)")
    expect(text).toContain("return (TsLeanCorpus.Apps.Ta.Union_U.V2 ({ n := (TsLean.JsNum.int 1) } : TsLeanCorpus.Apps.Ta.Record_V2))")
    expect(importedPaths(translation, TB)).toEqual([TA])
  })

  it("elaborates to ta.ts's union, never tb.ts's `U`, in the real Lean compiler", { timeout: 400000 }, async () => {
    const translation = translateAll([ta, tb])
    const text = [ta, tb].map((m) => { const file = fileOf(translation, m.path); return file.slice(file.indexOf("namespace ")) }).join("\n")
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
    expect(translateAll([ca, cb]).projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E511", "apps/ca.ts"], ["TSL-E511", "apps/cb.ts"]])
  })
})

/* ------------------------------------------------------------------ *
 * The other direction (T-P2-55 review): Lean core names the translator
 * writes qualified — `Option.map`, `Option.bind` (optional chaining, and since
 * T-P6-211 an element read `xs?.[0]`), `Option.getDM` (`k in v`, T-P6-211),
 * `List.map` (a set built from an array), `List.filterMap` (iterating a
 * set), `Int.repr` (a bigint in a template string). Lean resolves a written
 * `Option.map` inside the namespaces enclosing it FIRST, so a sibling module
 * `option.ts` (`<Parent>.Option`) declaring `map` captured it: the module
 * failed to build. They are written `_root_.`-qualified; `core-name-guard.test.ts`
 * holds the rule for every name, so the list below is only what `use.ts` holds.
 * ------------------------------------------------------------------ */

const CORE = `${DIR}/core-heads`
const USE = `${CORE}/use.ts`
const INNER_CORE = `${CORE}/outer/inner.ts`

describe("Lean core names are never captured by a module named like their namespace (T-P2-55 review)", () => {
  async function coreFixture(): Promise<readonly TsirModule[]> {
    const { program, outcomes } = await recorded(`${CORE}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    return program.modules
  }

  it("writes every Lean core head `_root_.`-qualified", async () => {
    const modules = await coreFixture()
    const text = fileOf(translateAll(modules), USE)
    for (const head of ["Option.map", "Option.bind", "Option.getDM", "List.map", "List.filterMap", "Int.repr"]) {
      expect(text, head).toContain(`_root_.${head} `)
      expect(text.replaceAll(`_root_.${head} `, ""), head).not.toContain(`${head} `)
    }
    const translation = translateAll(modules)
    expect(modules.flatMap((m) => capturableTypeNames(translation, m.path))).toEqual([])
    // Its types derive `Repr` and `BEq` in `Shapes.lean`, out of its namespace.
    expect(new Set(freeNames(besideDeclarations(translation, INNER_CORE)))).toEqual(new Set(["TsLean", "Except", "pure"]))
    expect(Object.values(translation.files).flatMap((file) => capturableNames(file, DEFAULT_LEAN_ROOT))).toEqual([])
  })

  it("agrees with Node in the real Lean compiler next to sibling modules Option, List and Int, and inside one that declares `Except`, `Repr` and `BEq`", { timeout: 600000 }, async () => {
    const modules = await coreFixture()
    const exports = (await import(pathToFileURL(join(REPO, USE)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const inner = (await import(pathToFileURL(join(REPO, INNER_CORE)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const use = prefix(USE)
    const innerNs = prefix(INNER_CORE)
    const object = `(TsLean.Unknown.obj [(TsLean.JsString.ofUtf16 "a", TsLean.Unknown.num ${numberTerm(1)})])`
    const rec = (x: number, y?: number): string => `(some ({ x := ${numberTerm(x)}, y := ${y === undefined ? "none" : `(some ${numberTerm(y)})`} } : ${use}.Record_P))`
    const rows: readonly [string, string, unknown][] = [
      [`${use}.getX (ε := Empty) ${rec(5)}`, "num", exports.getX!({ x: 5 })],
      [`${use}.getX (ε := Empty) none`, "num", exports.getX!(undefined)],
      [`${use}.getY (ε := Empty) ${rec(5, 7)}`, "num", exports.getY!({ x: 5, y: 7 })],
      [`${use}.getY (ε := Empty) ${rec(5)}`, "num", exports.getY!({ x: 5 })],
      [`${use}.setSum (ε := Empty) [${numberTerm(1)}, ${numberTerm(2)}, ${numberTerm(2)}]`, "num", exports.setSum!([1, 2, 2])],
      [`${use}.big (ε := Empty) 12`, "str", exports.big!(12n)],
      [`${use}.rootLocal (ε := Empty) ${rec(5)}`, "num", exports.rootLocal!({ x: 5 })],
      [`${use}.firstOf (ε := Empty) (some [${numberTerm(7)}, ${numberTerm(8)}])`, "num", exports.firstOf!([7, 8])],
      [`${use}.firstOf (ε := Empty) none`, "num", exports.firstOf!(undefined)],
      [`${use}.unitOf (ε := Empty) (some (TsLean.JsString.ofUtf16 "ab")) ${numberTerm(1)}`, "str", exports.unitOf!("ab", 1)],
      [`${use}.unitOf (ε := Empty) none ${numberTerm(1)}`, "str", exports.unitOf!(undefined, 1)],
      [`${use}.hasKey (ε := Empty) ${object} (TsLean.JsString.ofUtf16 "a")`, "bool", exports.hasKey!({ a: 1 }, "a")],
      [`${use}.hasKey (ε := Empty) ${object} (TsLean.JsString.ofUtf16 "b")`, "bool", exports.hasKey!({ a: 1 }, "b")],
      [`${innerNs}.viaExcept (ε := Empty) { n := ${numberTerm(5)} }`, "num", inner.viaExcept!({ n: 5 })],
      [`${innerNs}.viaRepr (ε := Empty) (.string (TsLean.JsString.ofUtf16 "a"))`, "num", inner.viaRepr!("a")],
      [`${innerNs}.viaRepr (ε := Empty) (.number ${numberTerm(5)})`, "num", inner.viaRepr!(5)],
      [`${innerNs}.viaBEq (ε := Empty) { held := .string (TsLean.JsString.ofUtf16 "a") }`, "num", inner.viaBEq!({ held: "a" })],
      [`${innerNs}.viaBEq (ε := Empty) { held := .number ${numberTerm(5)} }`, "num", inner.viaBEq!({ held: 5 })],
    ]
    expect(rows.map(([, , v]) => v)).toEqual([6, 1, 8, 1, 103, "12!", 6, 8, 1, "b", "!", true, false, 4005, 8001, 5, 16001, 5])
    const guards = rows.map(([call, kind, v]) => {
      const expected = kind === "num" ? numberTerm(v as number) : kind === "bool" ? String(v) : `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
      return `#guard (match (${call}).run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
    })
    const result = await lean(`${programText(modules)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
