import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-152: a conditional whose arms are one variant of a tagged union, `null` and `undefined` is a value of the
 * declared type. Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on
 * the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/nilable-union-conditional"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

/** Positive (a variant), zero (one nil) and negative (the other); 1 and 2 separate the two variant arms of `deep`, -1 and -2 the nils of `threeNils`. */
const NS = [2, 1, 0, -1, -2]
const FNS = ["inner", "innerSwapped", "nilsFirst", "outerNull", "outerUndef", "variantLast", "deep", "threeNils", "threeNilsFirst", "bothVariants", "alias", "own", "returned", "annotated", "argument", "field", "element", "unknownArgument", "numeric", "literal", "text", "literalField"]

const ROWS: readonly Row[] = [
  ...FNS.flatMap((fn) => NS.map((n) => ({ fn, args: [n] }))),
  ...["whole", "notOnlyNils", "nilableArm"].flatMap((fn) => NS.map((n) => ({ fn, args: [n, { _tag: "B", b: "bee" }] }))),
  { fn: "nilableArm", args: [1, null] },
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      // The other nil at a `T | undefined` is a wrong value in Node, never a row.
      if (v === (type.none === "undef" ? null : undefined)) throw new Error(`${String(v)} at a type that does not hold it`)
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField]
        return `(.${String(tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record }, e)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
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

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", ["Union_U", "Union_Own", "Record_Holder"], e.text), ...guards].join("\n")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

describe("a conditional of one variant of a tagged union and both nils (T-P6-152)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(Object.keys(exports)))
    expect(e.mod.functions.map((f) => f.name)).toEqual(expect.arrayContaining(Object.keys(exports)))
    // The headline facts are Node's: the variant, and each nil as itself.
    expect([exports["inner"]!(2), exports["inner"]!(0), exports["inner"]!(-1)]).toEqual([{ _tag: "A", a: 2 }, null, undefined])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "NilableUnionConditionalProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("an arm of nils only has the type of the enclosing conditional at every depth, and any other arm its own", { timeout: 900000 }, async () => {
    const { mod } = await fixture()
    /** The types of the conditionals of a function's returned value, outermost first. */
    const types = (fn: string): string[] => {
      const spell = (t: TsirType): string => (t.k === "option" ? `${spell(t.some)}?${t.none}` : t.k === "ref" ? t.decl.slice(t.decl.indexOf("#") + 1) : t.k)
      const walk = (e: TsirExpr): string[] => (e.k === "cond" ? [spell(e.type), ...walk(e.then), ...walk(e.else)] : [])
      return mod.functions.find((f) => f.name === fn)!.body.flatMap((s) => (s.k === "return" && s.value !== null ? walk(s.value) : []))
    }
    expect(types("inner")).toEqual(["UA?both", "UA?both"])
    expect(types("nilsFirst")).toEqual(["UA?both", "UA?both"])
    expect(types("threeNils")).toEqual(["UA?both", "UA?both", "UA?both"])
    expect(types("threeNilsFirst")).toEqual(["UA?both", "UA?both", "UA?both"])
    expect(types("outerNull")).toEqual(["UA?both", "UA?undef"])
    expect(types("outerUndef")).toEqual(["UA?both", "UA?null"])
    expect(types("variantLast")).toEqual(["UA?both", "UA?undef"])
    expect(types("nilableArm")).toEqual(["U?both", "U?null"])
  })

  it("control: a guard that gives one nil for the other is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "inner", args: [0] }, undefined, e)]), { name: "NilableUnionConditionalControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
