import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { collectExternalSignatures, type ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-FLOW-21: a `flatMap` callback's result is `U | readonly U[]`, flattened one level, and each arm lands in the call's
 * result element `U` (`flattenedResult`, `@ts-lean/tsir`'s `BUILTIN_FLOW_FACTS`). Where the arm differs from `U` only by an
 * option (`flatMap<number | undefined>((x) => [x])`), the translator now CONVERTS the callback's result (`List.map some`)
 * instead of emitting Lean whose callback does not have the external's declared type.
 *
 * `flatMap` stays an opaque external for these callbacks (the BLT README "Known limits"), so the rows run the emitted Lean
 * against a stand-in for each external (`TsLean.Array.flatMapM` over a list result, `mapM` over a single element: the JS
 * semantics of §23.1.3.13), `#guard`ed against a fresh Node run of the same fixture function. The stand-in is the model;
 * what is under test is the callback the translator emits, which the stand-in applies. */

const DIR = "packages/translate/test/fixtures/flatmap-result"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}
type Fn = (...args: unknown[]) => unknown

const NUMS: readonly (readonly number[])[] = [[], [1], [0, 1, 2, 3], [5, -1, 2, 2]]
const NUM_LISTS: readonly (readonly (readonly number[])[])[] = [[], [[]], [[1, 2], [], [3]]]
const STRS: readonly (readonly string[])[] = [[], ["a"], ["a", "bc", ""]]
const rule = (c: string, e: string): { readonly condition: string; readonly effect: string } => ({ condition: c, effect: e })
const RULES = [[], [rule("a", "b")], [rule("a", "b"), rule("c", "d"), rule("", "")]]
const TAGGED: readonly (readonly { readonly name: string; readonly tags: readonly string[] }[])[] = [[], [{ name: "n", tags: [] }], [{ name: "n", tags: ["x", "y"] }, { name: "m", tags: ["z"] }]]

const each = <T>(values: readonly T[], fn: string, ...rest: unknown[]): Row[] => values.map((v) => ({ fn, args: [v, ...rest] }))
const pairs = <T, U>(as: readonly T[], bs: readonly U[], fn: string): Row[] => as.flatMap((a) => bs.map((b) => ({ fn, args: [a, b] })))

const ROWS: Row[] = [
  ...["primArray", "primElement", "primIndex", "primExplicit", "primTuple", "emptyLocal", "sumFlat"].flatMap((fn) => each(NUMS, fn)),
  ...pairs(NUMS, NUMS, "primReadonly"),
  ...pairs(NUMS, NUMS, "primCaptured"),
  ...each(NUM_LISTS, "primNested"),
  ...["stringElement", "stringArray"].flatMap((fn) => each(STRS, fn)),
  ...["recArray", "recElement", "recFresh", "recOptionWiden"].flatMap((fn) => each(RULES, fn)),
  ...pairs(RULES, RULES, "recOthers"),
  ...each(TAGGED, "fieldArray"),
  // the option arms: converted (`List.map some`, `Option.map (List.map some)`, `some`), against Node
  ...["widenPrim", "widenPrimElement", "optElement", "optArray"].flatMap((fn) => each(NUMS, fn)),
]

/** The Lean term of a JavaScript value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num": {
      const n = v as number
      return `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
    }
    case "str":
      return `(TsLean.JsString.ofUnits #[${Array.from({ length: (v as string).length }, (_, k) => (v as string).charCodeAt(k)).join(", ")}])`
    case "bool":
      return v ? "true" : "false"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record") throw new Error(`not a record: ${type.decl}`)
      const record = v as Record<string, unknown>
      return `({ ${decl.fields.map((f) => `${f.name} := ${term(record[f.name], f.type, mod)}`).join(", ")} } : ${declName(type.decl, "record")})`
    }
    default:
      throw new Error(`no Lean term at ${type.k}`)
  }
}

const shown = (v: unknown): string => JSON.stringify(v) ?? "undefined"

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
      return `(${decl.fields.map((f) => term((v as Record<string, unknown>)[f.name], f.type, mod)).join(", ")})`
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
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted" && !REFUSED.has(o.decl.split("#")[1]!))).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The fixture functions the front or the translator refuses by design (an unmappable `never`, a tuple receiver). */
const REFUSED = new Set(["primChoice", "tupleReceiver"])

/** The stand-in of one `flatMap` external, chosen by the callback's result type R and the call's result `List U`:
 * `R = List U` flattens; `R = Option (List U)` flattens, an absent result being the one element `none`; a pair flattens as
 * its two members; any other R (the element `U` itself) is one element. */
function standIn(sig: ExternalSignature): string {
  const decl = sig.decl.replace(/TsLeanCorpus\.Packages\.Translate\.Test\.Fixtures\.FlatmapResult\.Input\./g, "")
  const callback = /\(p1 : \((.*)\)\) : TsLean\.JsResult ε \(List (.*)\)$/.exec(decl)
  if (callback === null) throw new Error(`unexpected external shape: ${decl}`)
  const arrows = callback[1]!.split(" → TsLean.JsResult ε ")
  const result = arrows[1]!
  const element = callback[2]!
  const withIndex = (arrows[0] as string).includes(" → ")
  const call = withIndex ? "TsLean.Array.mapIdxM (fun a i => p1 a i) p0" : "TsLean.Array.mapM p1 p0"
  const flatten =
    result === `(List ${element})` ? "rs.flatten"
    : result === `(Option (List ${element}))` ? "rs.flatMap (fun o => o.getD [none])"
    : result.startsWith("(") && result.includes(" × ") ? "rs.flatMap (fun p => [p.1, p.2])"
    : "rs"
  return `${sig.decl.replace(/^opaque /, "def ")} := do let rs ← ${call}; pure (${flatten})`
}

const withoutOpaques = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

describe("a flatMap callback result lands in the call's result element (T-FLOW-21), in the real Lean compiler against fresh Node runs", () => {
  it("every accepted shape elaborates and agrees with Node, the option arms through the converted callback", { timeout: 1800000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), mod))
    const signatures = collectExternalSignatures([mod]).filter((s) => !s.name.includes("ReadonlyArray_prototype_flatMap_f8563a1a"))
    const emitted = moduleText(mod).join("\n")
    const text = [withoutOpaques(mod), "namespace TsLeanCorpus.External", ...signatures.map(standIn), "end TsLeanCorpus.External", emitted, `open ${namespacePrefix(REL)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
    // the converted callbacks: an array arm into an option element, an element arm into an option element, an option arm
    expect(emitted).toContain("pure (_root_.List.map (fun x => (some x)) r_")
    expect(emitted).toMatch(/pure \(some r_\d+\)/)
    expect(emitted).toContain("pure (_root_.Option.map (fun x => (_root_.List.map (fun x => (some x)) x)) r_")
  })

  it("control: a stand-in that does not flatten is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const row = { fn: "primArray", args: [[1, 2]] }
    const guard = guardFor(row, exports.primArray!(...row.args), mod)
    const signatures = collectExternalSignatures([mod]).filter((s) => !s.name.includes("ReadonlyArray_prototype_flatMap_f8563a1a"))
    const wrong = signatures.map((s) => standIn(s).replace("rs.flatten", "rs.head!"))
    const text = [withoutOpaques(mod), "namespace TsLeanCorpus.External", ...wrong, "end TsLeanCorpus.External", moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, guard].join("\n")
    expect((await lean(text)).status).not.toBe(0)
  })

  it("the refused shapes: an unmappable `never` and a tuple receiver stay refused, with the codes they had", async () => {
    const { outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const byName = new Map(outcomes.map((o) => [o.decl.split("#")[1], o] as const))
    expect(byName.get("primChoice")?.codes.map(String)).toEqual(["TSL-E116"])
    // A tuple receiver has no emission, so the callback cannot be run on its elements either (T-P6-293).
    expect(byName.get("tupleReceiver")?.codes.map(String)).toEqual(["TSL-E214"])
  })
})
