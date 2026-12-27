import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirField, TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures, type ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-FLOW-31 (C01.25, D-02 Decisions 4 and 6): a library callback has ONE calling type, read by exactness (the front, with
 * the program's type table) and by the translator. A `flatMap` callback whose own result is a declared reference
 * (`rs.flatMap<NotedRule>((r) => ({ ... }))`, the callback typed at `Rule`) lands each arm in the call's result element
 * (`flattenedResult`), so the external is declared with the callback at the ELEMENT (`NotedRule`), the type `emitArgs`
 * converts the emitted callback to. Before, `libraryArgTypes` classified the arm without the table: the external was
 * declared at the callback's own `Rule` and Lean rejected the application.
 *
 * `flatMap` stays an opaque external, so the rows run the emitted Lean against a stand-in for each external (as in
 * `flatmap-result.test.ts`), `#guard`ed against a fresh Node run of the same fixture function. */

const DIR = "packages/translate/test/fixtures/lambda-result-exactness"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}
type Fn = (...args: unknown[]) => unknown

const rule = (c: string, e: string): { readonly condition: string; readonly effect: string } => ({ condition: c, effect: e })
const RULES = [[], [rule("a", "b")], [rule("a", "b"), rule("c", "d"), rule("", "")]]
const FUNCTIONS = ["lrFlatElement", "lrFlatOptionElement", "lrFlatAlias", "lrFlatAliasSame", "lrFlatPairSame", "lrFlatElementSame"]
const ROWS: Row[] = FUNCTIONS.flatMap((fn) => RULES.map((rs) => ({ fn, args: [rs] })))

/** The Lean term of a JavaScript value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "str":
      return `(TsLean.JsString.ofUnits #[${Array.from({ length: (v as string).length }, (_, k) => (v as string).charCodeAt(k)).join(", ")}])`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record") throw new Error(`not a record: ${type.decl}`)
      const record = v as Record<string, unknown>
      return `({ ${decl.fields.map((f) => `${f.name} := ${fieldTerm(record[f.name], f, mod)}`).join(", ")} } : ${declName(type.decl, "record")})`
    }
    default:
      throw new Error(`no Lean term at ${type.k}`)
  }
}

const shown = (v: unknown): string => JSON.stringify(v) ?? "undefined"

/** An optional field (`note?: string`) is an option in Lean: an absent key is `none`. */
const fieldTerm = (v: unknown, f: TsirField, mod: TsirModule): string => (f.optional ? (v === undefined ? "none" : `(some ${term(v, f.type, mod)})`) : term(v, f.type, mod))

/** A record has no `DecidableEq`: a result is compared through its projection to a tuple of its fields. */
function projection(type: TsirType, mod: TsirModule): string | undefined {
  switch (type.k) {
    case "array":
      return projection(type.elem, mod) === undefined ? undefined : `List.map (${projection(type.elem, mod)})`
    case "option":
      return projection(type.some, mod) === undefined ? undefined : `Option.map (${projection(type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      return decl?.k === "record" ? `fun r => (${decl.fields.map((f) => `r.${f.name}`).join(", ")})` : undefined
    }
    default:
      return undefined
  }
}

/** The term of `v` with every record flattened to the tuple of its fields (what `projection` maps to). */
function projectedTerm(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "array":
      return `[${(v as unknown[]).map((x) => projectedTerm(x, type.elem, mod)).join(", ")}]`
    case "option":
      return v === undefined ? "none" : `(some ${projectedTerm(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record") throw new Error(`not a record: ${type.decl}`)
      return `(${decl.fields.map((f) => fieldTerm((v as Record<string, unknown>)[f.name], f, mod)).join(", ")})`
    }
    default:
      return term(v, type, mod)
  }
}

function guardFor(row: Row, node: unknown, mod: TsirModule): string {
  const fn = mod.functions.find((f) => f.name === row.fn)!
  const params = fn.params.map((p, i) => term(row.args[i], p.type, mod))
  const head = `-- ${row.fn}(${row.args.map(shown).join(", ")}) — Node: ${shown(node)}`
  // A function that throws nothing by itself is generic in its error type.
  const error = fn.throws === null ? " (ε := Empty)" : ""
  const project = projection(fn.result, mod)
  const result = project === undefined ? "v" : `(${project}) v`
  return `${head}\n#guard (match (${row.fn}${error} ${params.join(" ")}).run with | some (.ok v) => decide (${result} = ${projectedTerm(node, fn.result, mod)}) | _ => false)`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The stand-in of one `flatMap` external, chosen by the callback's result type R and the call's result `List U`:
 * `R = List U` flattens; a pair flattens as its two members; any other R (the element `U` itself) is one element. */
function standIn(sig: ExternalSignature): string {
  const callback = /\(p1 : \((.*)\)\) : TsLean\.JsResult ε \(List (.*)\)$/.exec(sig.decl)
  if (callback === null) throw new Error(`unexpected external shape: ${sig.decl}`)
  const result = callback[1]!.split(" → TsLean.JsResult ε ")[1]!
  const element = callback[2]!
  const flatten =
    result === `(List ${element})` ? "rs.flatten"
    : result.startsWith("(") && result.includes(" × ") ? "rs.flatMap (fun p => [p.1, p.2])"
    : "rs"
  return `${sig.decl.replace(/^opaque /, "def ")} := do let rs ← TsLean.Array.mapM p1 p0; pure (${flatten})`
}

const withoutOpaques = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

/** The external a fixture function's emitted body calls (each fixture function makes one library call). */
function calledExternal(emitted: string, fn: string): string {
  const lines = emitted.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`def ${fn} `))
  const end = lines.findIndex((l, i) => i > start && l.startsWith("def "))
  const body = lines.slice(start, end === -1 ? undefined : end).join("\n")
  const names = [...body.matchAll(/TsLeanCorpus\.External\.(ext_\w+)/g)].map((m) => m[1]!)
  expect(names.length, `${fn} calls one external`).toBe(1)
  return names[0]!
}

describe("a flatMap callback is declared at the calling type the translator converts it to (T-FLOW-31)", () => {
  it("every external a module calls is the one External.lean declares: the emitter and the program index read the same calling type", async () => {
    const mod = await fixture()
    const emitted = moduleText(mod).join("\n")
    const declared = new Map(collectExternalSignatures([mod]).map((s) => [s.name, s.decl] as const))
    for (const fn of FUNCTIONS) expect(declared.has(calledExternal(emitted, fn)), fn).toBe(true)
  })

  it.each([
    // The finding: a record arm wider than its own type lands at the element (`NotedRule`), not at its own `Rule`.
    ["lrFlatElement", "(p1 : (α0 → TsLean.JsResult ε α1)) : TsLean.JsResult ε (List α1)"],
    // An option of a record arm: at the option element.
    ["lrFlatOptionElement", "(p1 : (α0 → TsLean.JsResult ε (Option α1))) : TsLean.JsResult ε (List (Option α1))"],
    // An array arm (the alias is read through): each item at the element.
    ["lrFlatAlias", "(p1 : (α0 → TsLean.JsResult ε (List α1))) : TsLean.JsResult ε (List α1)"],
    // No widening: the arm's own type is the element's, for a record, an array alias and a tuple alias alike.
    ["lrFlatElementSame", "(p1 : (α0 → TsLean.JsResult ε α0)) : TsLean.JsResult ε (List α0)"],
    ["lrFlatAliasSame", "(p1 : (α0 → TsLean.JsResult ε (List α0))) : TsLean.JsResult ε (List α0)"],
    ["lrFlatPairSame", "(p1 : (α0 → TsLean.JsResult ε (α0 × α0))) : TsLean.JsResult ε (List α0)"],
  ])("%s declares its callback as %s", async (fn, tail) => {
    const mod = await fixture()
    const name = calledExternal(moduleText(mod).join("\n"), fn)
    const sig = collectExternalSignatures([mod]).find((s) => s.name === name)
    expect(sig?.decl.endsWith(tail), sig?.decl).toBe(true)
  })

  it("every row elaborates and agrees with Node in the real Lean compiler", { timeout: 1800000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod))
    const emitted = moduleText(mod).join("\n")
    const text = [withoutOpaques(mod), "namespace TsLeanCorpus.External", ...collectExternalSignatures([mod]).map(standIn), "end TsLeanCorpus.External", emitted, `open ${namespacePrefix(REL)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
    // The widening fills the absent `note` with `none` in the converted callback.
    expect(emitted).toContain("note := none")
  })

  it("control: a stand-in that does not flatten is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const row = { fn: "lrFlatAlias", args: [RULES[2]] }
    const guard = guardFor(row, exports.lrFlatAlias!(...row.args), mod)
    const wrong = collectExternalSignatures([mod]).map((s) => standIn(s).replace("rs.flatten", "rs.head!"))
    const text = [withoutOpaques(mod), "namespace TsLeanCorpus.External", ...wrong, "end TsLeanCorpus.External", moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, guard].join("\n")
    expectRejected(await lean(text), FALSE_GUARD)
  })
})
