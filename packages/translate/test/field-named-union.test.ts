import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-226: a union written in place in a field took the declaration of the alias, interface or enum that has the field's name, or
 * of the union at another field of that name, and the readers of the lost declaration did not elaborate. Every row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real
 * compiler. `packages/front/test/field-named-union.test.ts` reads the declarations. */

const DIR = "packages/translate/test/fixtures/field-named-union"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly arg: unknown
}

const P = { k: "p" }
const Q = { k: "q" }
const XY = [{ k: "x", n: 7 }, { k: "y" }]
const leaf = { k: "leaf", v: 5 }
const node = (held: unknown) => ({ k: "node", in: { Tree: held } })
const OPTIONAL = [{ nil: null }, { nil: P }, { R: Q, nil: null }, { R: P, nil: Q }]
const over = (fn: string, args: readonly unknown[]): Row[] => args.map((arg) => ({ fn, arg }))

const ROWS: readonly Row[] = [
  ...over("ofAlias", XY),
  ...["ofField", "both"].flatMap((fn) => over(fn, [{ R: { k: "p", n: "s" } }, { R: Q }])),
  ...over("ofLate", XY),
  ...over("ofFirst", [{ late: P }, { late: Q }]),
  ...over("depth", [leaf, node(Q), node({ k: "p", up: leaf }), node({ k: "p", up: node(Q) })]),
  ...over("numberIn", [{ body: { k: "p", n: 3 } }, { body: Q }]),
  ...over("textIn", [{ body: { k: "p", t: "u" } }, { body: Q }]),
  ...over("passed", [{ other: { k: "p", n: 4 } }, { other: Q }]),
  ...over("ofFace", [{ z: 9 }]),
  ...over("ofKind", ["one", "two"]),
  ...over("ofNamed", [{ Face: P, Kind: { k: "p", m: 8 } }, { Face: Q, Kind: { k: "p", m: 8 } }, { Face: P, Kind: Q }]),
  ...["ofOptional", "ofNil", "inPlace"].flatMap((fn) => over(fn, OPTIONAL)),
  ...over("ofNested", [{ in: { R: P } }, ...XY.map((f) => ({ in: { R: { k: "q", f } } }))]),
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
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "option":
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField]
        return `(.${String(tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record }, e)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `«${f.name}» := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.includes(`${REL}#`) && o.codes.length > 0)).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

function guardFor(row: Row, answer: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) Node: ${JSON.stringify(answer)}\n#guard (match (${row.fn} (ε := Empty) ${term(row.arg, fn.params[0]!.type, e)}).run with | some (.ok v) => v == ${term(answer, fn.result, e)} | _ => false)`
}

describe("a union in a field that has the name of another declaration (T-P6-226)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (arg: unknown) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(row.arg), e))), { name: "FieldNamedUnionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard with the answer of the other union is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "ofField", arg: { R: { k: "p", n: "s" } } }, "none", e)]), { name: "FieldNamedUnionControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
