import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { collectExternalSignatures } from "../src/externals.ts"
import { atKnownVoids } from "../src/void-values.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { typeofCtorName } from "../src/typeof-unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-105: `x?.f(…)` over `x: T | null | undefined`, for a library row or an external `f`. The receiver's carrier is
 * `TsLean.Nilable`; the chain reads its payload (`val?`), so either nil skips the call, its arguments included, and the
 * chain's value is `undefined`. Every row runs the fixture function in Node (this process imports the fixture) and becomes
 * a `#guard` on the emitted Lean, through the real compiler; an external is implemented on the library's own functions. */

const DIR = "packages/translate/test/fixtures/nilable-chain-calls"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The model fails where Node answers (an argument or a callback result that is no integer). */
  readonly fails?: true
}

const NILS = [null, undefined]
const DATES = [new Date(0), new Date(5), new Date(Number.NaN)]
const TEXTS = ["", "banana", "xyz"]
const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))
const holder = (part: object): object => ({ when: null, xs: null, s: undefined, ...part })

const ROWS: readonly Row[] = [
  ...over(["time", "timeOf", "widened", "isUndefined", "aliased", "result", "noUndefined", "noNull"], [...NILS, ...DATES]),
  ...over(["noDate"], [...NILS, ...TEXTS, new Date(0)]),
  ...over(["onlyNull"], [null, ...DATES]),
  ...over(["onlyUndefined"], [undefined, ...DATES]),
  ...over(["has", "upper", "generic"], [...NILS, ...TEXTS]),
  ...over(["setHas"], [...NILS, new Set(["k"]), new Set(["z"])], "k"),
  ...over(["mapped"], [...NILS, [], [1, 2]], 3),
  ...over(["sliced", "twice", "length"], [...NILS, [], [1, 2]]),
  // The argument is evaluated only when the receiver is present: the model fails on `n + 0.5`.
  ...over(["lazy"], NILS, 3),
  { fn: "lazy", args: [[1], 3], fails: true },
  ...over(["lookup"], [...NILS, new Map([["k", 7]]), new Map([["z", 7]])], "k"),
  ...over(["found"], [...NILS, [1, 5], [1]], 3),
  ...[0, 1, 9].flatMap((i) => over(["joined"], [...NILS, [undefined, 4]], i)),
  ...over(["kept"], [...NILS, [], [undefined, 4, undefined, 5]]),
  // `repeat(-1)` throws a RangeError in both runs, only when the receiver is present.
  ...over(["lazyExternal"], [...NILS, "a"], "a"),
  ...over(["each"], [...NILS, [1, 2]], 1),
  ...[true, false].flatMap((c) => over(["bound"], [...NILS, ...DATES], c)),
  ...over(["field"], [...NILS, ...DATES].map((when) => holder({ when }))),
  ...over(["fieldExternal"], [...NILS, ...TEXTS].map((s) => holder({ s }))),
  ...over(["fieldFallible"], [holder({ xs: undefined }), holder({ xs: null }), holder({ xs: [1, 2] })], 2),
  ...over(["member"], [...NILS, ...DATES].map((d) => [1, d, "a"])),
  ...over(["memberExternal"], [...NILS, ...TEXTS].map((s) => [1, null, s])),
]
/** A function that only gives another its receiver. */
const HELPERS = ["give"]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  if (isDateValueType(type)) {
    const t = (v as Date).getTime()
    return Number.isNaN(t) ? "TsLean.JsDate.nanCell" : `(TsLean.JsDate.cellOfInt ${t})`
  }
  switch (type.k) {
    case "num":
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "void":
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, e)).join(", ")})`
    case "map":
      return [...(v as Map<string, unknown>)].reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${term(k, { k: "str" }, e)}) ${term(x, type.value, e)})`, "TsLean.JsMap.empty")
    case "set":
      return [...(v as Set<string>)].reduce((s, k) => `(TsLean.JsSet.add ${s} (TsLean.JsKey.str ${term(k, { k: "str" }, e)}))`, "TsLean.JsSet.empty")
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") {
        const field = (f: (typeof decl.fields)[number]): string => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`
        return `{ ${decl.fields.map(field).join(", ")} }`
      }
      if (decl?.k === "typeofUnion") {
        const kind = typeof v === "string" ? "str" : "opaque"
        return `(${typeofCtorName(e.names, decl, typeof v as "string")} ${term(v, decl.members.find((m) => m.k === kind)!, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

/** The members the fixture calls that have no row, on the library's own functions. One declared for a chain has the
 * chain's `T | undefined` as its result. */
function standIn(sig: { readonly name: string; readonly decl: string }): string {
  const member = /^ext_es_(\w+)_[0-9a-f]{8}$/.exec(sig.name)?.[1]
  const some = (call: string): string => (/ : TsLean\.JsResult ε \(Option /.test(sig.decl) ? `do let r ← ${call}; pure (some r)` : call)
  const bodies: Record<string, string> = {
    String_prototype_toUpperCase: some("TsLean.JsString.toUpperCase p0"),
    String_prototype_includes: some("pure ((List.range (p0.units.size + 1)).any (fun i => (p0.units.toList.drop i).take p1.units.size == p1.units.toList))"),
    // The fixture calls it only with -1: a RangeError.
    String_prototype_repeat: "TsLean.failModel .unsupported",
    Array_prototype_forEach: "do let _ ← TsLean.Array.mapM p1 p0; pure ()",
  }
  if (member === undefined || bodies[member] === undefined) throw new Error(`no stand-in for the external ${sig.name}`)
  return `${sig.decl.replace(/^opaque /, "def ")} := ${bodies[member]}`
}

/** The header with the corpus externals removed: the probe defines the ones the module calls. */
const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const probe = (e: Emitted, guards: readonly string[]): string =>
  [header(e.mod), "namespace TsLeanCorpus.External", ...collectExternalSignatures(atKnownVoids([e.mod])).map(standIn), "end TsLeanCorpus.External", e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const shown = (v: unknown): string => (v instanceof Date ? `Date(${v.getTime()})` : v instanceof Map || v instanceof Set ? JSON.stringify([...v]) : JSON.stringify(v) ?? "undefined")

function guardFor(row: Row, node: { readonly value: unknown } | "throws", e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const expected = node === "throws" || row.fails === true ? "| some (.error _) => true" : `| some (.ok v) => v == ${term(node.value, fn.result, e)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${node === "throws" ? node : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("a library call through an optional chain on `T | null | undefined` (T-P6-105)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set([...ROWS.map((r) => r.fn), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const run = (row: Row): { readonly value: unknown } | "throws" => {
      try {
        return { value: exports[row.fn]!(...row.args) }
      } catch {
        return "throws"
      }
    }
    // The headline facts are Node's: `null` short-circuits to `undefined`, and the argument that throws does not run.
    expect([exports["widened"]!(null), exports["isUndefined"]!(null), run({ fn: "lazyExternal", args: [null, "a"] }), run({ fn: "lazyExternal", args: ["a", "a"] })]).toEqual([undefined, true, { value: undefined }, "throws"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, run(row), e))), { name: "NilableChainCallsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that keeps `null` as the chain's value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "widened", args: [null] }, { value: null }, e)]), { name: "NilableChainCallsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("the receiver is read through `val?` once; a receiver with one nil, or narrowed to one, is the `Option` it was", async () => {
    const { text } = await fixture()
    const body = (name: string): string => defOf(text, name)
    expect(body("timeOf")).toMatch(/_root_\.Option\.map \(fun (v_\d+) => \(TsLean\.JsDate\.\w+ \1\)\) \(TsLean\.Nilable\.val\? x\)/)
    for (const name of ["mapped", "upper", "each"]) expect(body(name)).toMatch(/match \(TsLean\.Nilable\.val\? x\) with\n +\| none => pure (?:none|\(\))\n +\| some v_\d+ => do/)
    expect(body("twice").match(/Nilable/g)).toHaveLength(2)
    for (const name of ["onlyNull", "onlyUndefined"]) expect(body(name)).not.toContain("Nilable")
    for (const name of ["noUndefined", "noNull"]) expect(body(name)).not.toContain("val?")
  })

  it("a receiver declared at an alias of the option is read through `val?` too (the front end inlines such an alias today)", async () => {
    const { mod } = await fixture()
    const fn = mod.functions.find((f) => f.name === "timeOf")!
    const id = `t:${REL}#Absent`
    const alias = { k: "alias", id, name: "Absent", target: fn.params[0]!.type, span: fn.span } as unknown as TsirTypeDecl
    const viaAlias = JSON.parse(JSON.stringify(fn), (_, v) => (v?.k === "option" && v.none === "both" ? { k: "ref", decl: id } : v)) as typeof fn
    expect(viaAlias.params[0]!.type).toEqual({ k: "ref", decl: id })
    const text = moduleText({ ...mod, types: [...mod.types, alias], functions: [viaAlias], constants: [] }).join("\n")
    expect(defOf(text, "timeOf")).toMatch(/_root_\.Option\.map \(fun [^\n]+ \(TsLean\.Nilable\.val\? x\)/)
  })

  it("a chain whose own value is `T | null | undefined` (the member returns `null`) is refused, whatever nil the receiver holds", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === `${DIR}/refused.ts`) as TsirModule
    const refused = (m: TsirModule): unknown[] => {
      const { declarations } = translate([m])
      return m.functions.map((f) => [f.name, declarations.get(f.id as string)])
    }
    const library = expect.objectContaining({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("the library call `lib:es/Array#prototype.reduce` on an optional-chain receiver whose value is `T | null | undefined`") })
    expect(refused(mod)).toEqual([["bothNils", library], ["oneNil", library]])
    // The same call as an external (the front end records one for `x?.at(0)` over `(number | null)[] | undefined`, T-P6-131).
    const external = JSON.parse(JSON.stringify(mod), (_, v) => (v?.k === "libCall" ? { ...v, k: "extCall", ext: "x:t/nullable", model: undefined, form: undefined } : v)) as TsirModule
    const detail = expect.objectContaining({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("the external call `x:t/nullable` on an optional-chain receiver whose value is `T | null | undefined`") })
    expect(refused(external)).toEqual([["bothNils", detail], ["oneNil", detail]])
  })
})
