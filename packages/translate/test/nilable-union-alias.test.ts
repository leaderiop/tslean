import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-139: a value of an alias whose target is a tagged union and `undefined`, `null` or both is an option of the union: a
 * test for either nil, `?.` on the tag, a present value, a returned nil, a field and a recursive alias. Every row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. */

const DIR = "packages/translate/test/fixtures/nilable-union-alias"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const US = [{ _tag: "A", a: 5 }, { _tag: "B", b: "bee" }]
const OWNS = [{ k: "x", n: 4 }, { k: "y", s: "why" }]
/** Without the key, with it `undefined`, and with a value. */
const CHAINS = [{ k: "y" }, { k: "x" }, { k: "x", n: undefined }, { k: "x", n: { k: "y" } }, { k: "x", n: { k: "x" } }]
const leaf = (v: number) => ({ t: "leaf", v })
const over = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

const ROWS: readonly Row[] = [
  ...over(["undefOf", "chainUndef", "inPlace", "optTag", "narrowed", "relayed"], [undefined, ...US]),
  ...over(["nullOf", "nullTag"], [null, ...US]),
  ...over(["bothUndef", "bothNull", "midUndef", "midNull", "bothTag"], [undefined, null, ...US]),
  ...over(["ownUndef", "ownTag", "ownText"], [undefined, ...OWNS]),
  ...over(["ownBothUndef", "ownBothNull"], [undefined, null, ...OWNS]),
  ...over(["tagOf"], US),
  ...over(["optOf", "nullUOf", "bothOf", "ownOf"], [3, 0, -1]),
  ...over(["fieldUndef", "fieldOwn", "fieldOptional"], [{ u: undefined, own: OWNS[0], w: US[0] }, { u: US[1], own: undefined }]),
  ...over(["sum"], [null, leaf(3), { t: "node", l: leaf(3), r: null }, { t: "node", l: null, r: { t: "node", l: leaf(4), r: leaf(5) } }]),
  ...over(["linkUndef", "linkNext", "linkLength"], [undefined, { k: "y" }, { k: "x" }, { k: "x", n: undefined }, { k: "x", n: { k: "y" } }, { k: "x", n: { k: "x" } }]),
  ...over(["linkBuilt"], [1, 0, -1]),
  ...over(["selfNext", "selfLength", "selfBuilt", "wholeNext", "wholeTag", "wholeBuilt"], CHAINS),
  ...over(["total"], [undefined, { c: "last", v: 7 }, { c: "cons", v: 1, rest: undefined }, { c: "cons", v: 1, rest: { c: "last", v: 2 } }]),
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

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", ["Union_U", "Union_Own"], e.text), ...guards].join("\n")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

describe("a value of an alias of a tagged union with a nil (T-P6-139)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: the nil is found, and only the right one.
    expect([exports["undefOf"]!(undefined), exports["nullOf"]!(null), exports["bothUndef"]!(null), exports["bothNull"]!(null)]).toEqual([true, true, false, true])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "NilableUnionAliasProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that gives the nil's test `false` is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "undefOf", args: [undefined] }, false, e)]), { name: "NilableUnionAliasControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
