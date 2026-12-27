import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-154: a union written through a generic alias of a nil (`Maybe<U>`), or with its nils taken away (`NonNullable`, `Exclude`,
 * a conditional), is the union itself: narrowed, defaulted, passed to a function at another spelling, built and recursive. Every row
 * runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the
 * real compiler. */

const DIR = "packages/translate/test/fixtures/generic-nil-alias"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const Y = { k: "y" }
/** Without the key, with it `undefined`, and with a value. */
const AS = [Y, { k: "x", v: 1 }, { k: "x", v: 2, n: undefined }, { k: "x", v: 3, n: Y }, { k: "x", v: 4, n: { k: "x", v: 5 } }]
const RESULTS = [{ r: "ok", v: 7 }, { r: "no" }]
const TAGGED = [{ w: "one", v: 3 }, { w: "two" }]
const leaf = (v: number) => ({ o: "leaf", v })
const over = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

const ROWS: readonly Row[] = [
  ...over(["textOf", "bare", "stripped", "lifted"], AS),
  ...[...AS].flatMap((v) => [Y, AS[1]].map((d) => ({ fn: "orElse", args: [v, d] }))),
  ...over(["undefOf", "narrowed", "generic", "excluded"], [undefined, ...AS]),
  ...over(["nullNarrowed", "inPlace"], [null, ...AS]),
  ...over(["bothNarrowed"], [undefined, null, ...AS]),
  ...[undefined, null, ...AS].map((v) => ({ fn: "bothDefault", args: [v, Y] })),
  ...over(["built", "relayed"], [1, 0, -1]),
  ...over(["okOf", "okPlace"], RESULTS),
  ...over(["okOrNull"], [null, ...RESULTS]),
  ...over(["tagOf", "reordered"], TAGGED),
  ...over(["optReordered"], [undefined, ...TAGGED]),
  ...over(["sum"], [leaf(3), { o: "node", l: null, r: undefined }, { o: "node", l: leaf(1), r: undefined }, { o: "node", l: { o: "node", l: null, r: leaf(4) }, r: leaf(5) }]),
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

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, "deriving instance BEq for Union_A10", ...guards].join("\n")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

describe("a value of a union written through a generic alias of a nil (T-P6-154)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: a present field wins over the default, and an absent one takes it.
    expect([exports["orElse"]!(AS[4], Y), exports["orElse"]!(AS[1], Y), exports["bothNarrowed"]!(null), exports["bothNarrowed"]!(undefined)]).toEqual(["x", "y", "null", "undefined"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "GenericNilAliasProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that gives the present field's text for the default is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "orElse", args: [AS[1], Y] }, "x", e)]), { name: "GenericNilAliasControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
