import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { isDateValueType } from "@ts-lean/tsir/builtins"
import { collectExternalSignatures, externalSignature } from "../src/externals.ts"
import { atKnownVoids } from "../src/void-values.ts"
import type { ExternalSignature } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-131: an external whose signature holds `T | null | undefined` is declared on `TsLean.Nilable`, the carrier its
 * values have, wherever the type stands. The declarations themselves (`opaque`) are compiled with the module that calls
 * them; then each is implemented at its declared type, and every row runs the fixture function in Node (this process
 * imports the fixture) and becomes a `#guard` on the emitted Lean. */

const DIR = "packages/translate/test/fixtures/nilable-externals"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))
const mapsOf = (...values: readonly unknown[]): Map<string, unknown>[] => [new Map(), ...values.map((v) => new Map([["a", v]]))]

const LIST = [4, null, undefined]
const ROWS: readonly Row[] = [
  ...over(["plainAt", "isUndefined", "isNull"], [[], [null, 1], [3, null]]),
  ...over(["plainGet"], mapsOf(null, 7)),
  ...over(["point"], mapsOf(null, { a: 7 }), "a"),
  ...over(["mget"], mapsOf(null, undefined, new Date(5)), "a"),
  ...[0, 1, 2, 3, -1, -2].flatMap((i) => over(["atBoth"], [LIST], i)),
  ...over(["reversed", "each"], [[], LIST, [undefined, 4]]),
  ...[null, undefined, 4, 5].flatMap((y) => over(["includes"], [[], [null], [undefined], LIST], y)),
  ...[undefined, 4].flatMap((y) => over(["includesOptional"], [[null], LIST], y)),
  ...[null, 4].flatMap((y) => over(["includesNullable"], [[null], [undefined], LIST], y)),
  ...over(["includesNull", "includesUndefined"], [[], [null], [undefined], [4], LIST]),
  ...over(["undefinedToNull", "nullToUndefined"], [[], LIST]),
  ...over(["sortedNulls"], [[], [null, "z", "a"]]),
  ...over(["sortedUndefineds"], [[], [undefined, "z", "a"]]),
  ...over(["includesNumber"], [[null, undefined], LIST], 4),
  // `with(0, v)` on the empty array is a RangeError.
  ...[null, undefined, 5].flatMap((v) => over(["replaced"], [[], LIST], v)),
  ...over(["orDefault"], mapsOf(null, "", "x"), "a"),
  ...over(["narrowed"], mapsOf(null, 7), "a"),
  ...over(["onlyUndefined"], mapsOf(7), "a"),
  ...[null, 4].flatMap((y) => over(["onlyNull"], [[], [null], [4]], y)),
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  if (isDateValueType(type)) return `(TsLean.JsDate.cellOfInt ${(v as Date).getTime()})`
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "void":
    case "undef":
      return "()"
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, mod)).join(", ")}]`
    case "map":
      return [...(v as Map<string, unknown>)].reduce((m, [k, x]) => `(TsLean.JsMap.set ${m} (TsLean.JsKey.str ${term(k, { k: "str" }, mod)}) ${term(x, type.value, mod)})`, "TsLean.JsMap.empty")
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, mod)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, mod)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, mod)}`).join(", ")} }`
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

/** The text an element is sorted by (ECMA-262 §23.1.3.30.2: `undefined` is last and has none). */
const sortText = (x: string): string => `(${x}.getD (TsLean.JsString.ofUtf16 "null"))`

/** The external on the library's own functions, at the type it is declared with: an element read that is absent is
 * `undefined`, one that is there keeps its own nil. */
function standIn(sig: ExternalSignature): string {
  const member = sig.id.split("#prototype.")[1]!
  const both = /\(p0 : \(\S+ \(TsLean\.Nilable /.test(sig.decl)
  const holdsNull = /\(p0 : \(\S+ \(Option \/- null -\/ /.test(sig.decl)
  const read = both ? "r.getD .undef" : holdsNull ? "match r with | none => .undef | some v => TsLean.Nilable.ofNullOption v" : "r"
  /** The searched value at the element's type: the nil of a `Unit` or an `Option` is the one the declaration says. */
  const soughtAt: readonly (readonly [RegExp, string])[] = [
    [/\(p1 : \(TsLean\.Nilable /, "p1"],
    [/\(p1 : \(Option \/- null -\/ /, "(TsLean.Nilable.ofNullOption p1)"],
    [/\(p1 : \(Option /, "(TsLean.Nilable.ofUndefOption p1)"],
    [/\(p1 : Unit \/- null -\/\)/, "TsLean.Nilable.null"],
    [/\(p1 : Unit\)/, "TsLean.Nilable.undef"],
    [/\(p1 : /, "(TsLean.Nilable.val p1)"],
  ]
  const sought = both ? soughtAt.find(([type]) => type.test(sig.decl))?.[1] : "p1"
  const bodies: Record<string, string> = {
    at: `do let r ← TsLean.Array.atIndex p0 p1; pure (${read})`,
    get: `do let r ← pure (TsLean.JsMap.get p0 (TsLean.JsKey.str p1)); pure (${read})`,
    toReversed: "pure p0.reverse",
    includes: `pure (p0.any (fun x => decide (x = ${sought})))`,
    with: "match p0 with | _ :: rest => pure (p2 :: rest) | [] => TsLean.failModel .unsupported",
    flatMap: "do let r ← TsLean.Array.mapM p1 p0; pure r.flatten",
    toSorted: `pure (p0.mergeSort (fun a b => ${holdsNull ? `TsLean.JsString.le ${sortText("a")} ${sortText("b")}` : `b.isNone || (a.isSome && TsLean.JsString.le ${sortText("a")} ${sortText("b")})`}))`,
    // The fixture calls it only with -1: a RangeError.
    repeat: "TsLean.failModel .unsupported",
    forEach: "do let _ ← TsLean.Array.mapM p1 p0; pure ()",
  }
  if (bodies[member] === undefined) throw new Error(`no stand-in for the external ${sig.name}`)
  return `${sig.decl.replace(/^opaque /, "def ")} := ${bodies[member]}`
}

/** The header with the corpus externals removed: the probe declares the ones the module calls. */
const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")

const probe = (e: Emitted, external: (sig: ExternalSignature) => string, guards: readonly string[]): string =>
  [header(e.mod), "namespace TsLeanCorpus.External", ...collectExternalSignatures(atKnownVoids([e.mod])).map(external), "end TsLeanCorpus.External", e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

const shown = (v: unknown): string => (v instanceof Map ? `Map(${shown([...v])})` : Array.isArray(v) ? `[${v.map(shown).join(", ")}]` : (JSON.stringify(v) ?? "undefined"))

function guardFor(row: Row, node: { readonly value: unknown } | "throws", e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e.mod)).join(" ")})`
  const expected = node === "throws" ? "| some (.error _) => true" : `| some (.ok v) => v == ${term(node.value, fn.result, e.mod)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${node === "throws" ? node : shown(node.value)}\n#guard (match ${call}.run with ${expected} | _ => false)`
}

describe("an external whose signature holds `T | null | undefined` (T-P6-131)", () => {
  it("the module compiles against the externals exactly as they are declared", { timeout: 900000 }, async () => {
    const outcome = await lean(probe(await fixture(), (sig) => sig.decl, []), { name: "NilableExternalsDeclared" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const run = (row: Row): { readonly value: unknown } | "throws" => {
      try {
        return { value: exports[row.fn]!(...row.args) }
      } catch {
        return "throws"
      }
    }
    // The headline facts are Node's: a stored `null` and an absent element are two values.
    expect([exports["plainAt"]!([null]), exports["plainAt"]!([]), exports["plainGet"]!(new Map([["a", null]])), exports["plainGet"]!(new Map())]).toEqual([null, undefined, null, undefined])
    const outcome = await lean(probe(e, standIn, ROWS.map((row) => guardFor(row, run(row), e))), { name: "NilableExternalsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that reads a stored `null` as `undefined` is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, standIn, [guardFor({ fn: "plainAt", args: [[null]] }, { value: undefined }, e)]), { name: "NilableExternalsControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("two calls that differ only in the nil they pass, return or hold call two externals", async () => {
    const { text } = await fixture()
    const called = (fn: string): string => new RegExp(`def ${fn} [^]*?(ext_\\w+)`).exec(text)![1]!
    const pairs = [["includesNull", "includesUndefined"], ["includesNullable", "includesOptional"], ["undefinedToNull", "nullToUndefined"], ["sortedNulls", "sortedUndefineds"]] as const
    for (const [a, b] of pairs) {
      expect(called(a).replace(/_[0-9a-f]{8}$/, ""), a).toBe(called(b).replace(/_[0-9a-f]{8}$/, ""))
      expect(called(a), a).not.toBe(called(b))
    }
  })

  it("a payload is numbered with the rest of the signature: two record types are two variables", () => {
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:a.ts#${name}` })
    const sig = externalSignature("x:t/f", [{ k: "option", some: ref("A"), none: "both" }, ref("A")], ref("B"), { k: "array", elem: ref("B"), readonly: false })
    expect(sig.decl.replace(sig.name, "f")).toBe("opaque f {ε : Type} {α0 α1 : Type} (p0 : (List α0)) (p1 : (TsLean.Nilable α1)) (p2 : α1) : TsLean.JsResult ε α0")
  })

  it("each option is spelled by its own nil: `Nilable` for both, `Option` for one, a `null` marked, at every place of the signature", () => {
    const num: TsirType = { k: "num" }
    const opt = (none: "undef" | "null" | "both"): TsirType => ({ k: "option", some: num, none })
    const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
    const signature = (none: "undef" | "null" | "both"): string => {
      const fn: TsirType = { k: "fn", params: [opt(none)], result: opt(none), throws: null }
      const sig = externalSignature("x:t/f", [opt(none), fn], opt(none), list(opt(none)))
      return sig.decl.replace(sig.name, "f")
    }
    const expected = (c: string): string => `opaque f {ε : Type} (p0 : (List (${c} TsLean.JsNum))) (p1 : (${c} TsLean.JsNum)) (p2 : ((${c} TsLean.JsNum) → TsLean.JsResult ε (${c} TsLean.JsNum))) : TsLean.JsResult ε (${c} TsLean.JsNum)`
    expect([signature("undef"), signature("null"), signature("both")]).toEqual([expected("Option"), expected("Option /- null -/"), expected("TsLean.Nilable")])
    const unit = (k: "undef" | "null" | "void"): string => externalSignature("x:t/f", [{ k }], num).decl.replace(/^.*?\(p0/, "(p0")
    expect([unit("undef"), unit("void"), unit("null")]).toEqual(["Unit", "TsLean.JsVoid", "Unit /- null -/"].map((t) => `(p0 : ${t}) : TsLean.JsResult ε TsLean.JsNum`))
    // The receiver of a chain is still its payload, whichever nils it may hold.
    const chained = (none: "undef" | "both"): string => externalSignature("x:t/f", [], opt("undef"), { k: "option", some: list(num), none }).decl
    expect(chained("both")).toBe(chained("undef"))
    expect(chained("both")).toContain("(p0 : (List TsLean.JsNum))")
  })
})
