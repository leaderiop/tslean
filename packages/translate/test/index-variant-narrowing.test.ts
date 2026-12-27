import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-113: `t[1]._tag === "A" ? t[1].a : …` over `t: readonly [number, S]`, and the same read of an array element. The
 * checker narrows the tagged union to one variant, the Lean element stays the declared union, and the read takes it through
 * the union's `tsAs_<tag>`, as the read of a local or a field does; a wrong narrowing is a model failure. It was emitted as a
 * projection on the union value, which Lean rejects. Every row runs the fixture function in Node (this process imports the
 * fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/index-variant-narrowing"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const S_VALUES = [{ _tag: "A", a: "x" }, { _tag: "A", a: "" }, { _tag: "B", b: 3 }]
const THREE = [{ kind: "x", x: "ab" }, { kind: "y", y: 0 }, { kind: "y", y: 2 }, { kind: "z" }]
const FLAGS = [{ ok: true, value: "v" }, { ok: false, code: 1 }]
const RIGHTS = [{ _tag: "A", a: "x" }, { _tag: "C", c: 3 }]
const BOOMS = [{ _tag: "Plain", n: 3 }, { _tag: "Plain", n: 4 }, { _tag: "Other", m: 5 }]

const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))
const lists = (values: readonly unknown[]): readonly unknown[] => [[], ...values.map((v) => [v, values[0]])]
const pairs = (values: readonly unknown[]): readonly unknown[] => values.map((v) => [1, v])

const ROWS: readonly Row[] = [
  ...each(["memberField", "memberElse", "memberBound", "memberArg", "memberRet", "memberTag", "mergedMember"], pairs(S_VALUES)),
  ...each(["memberFirst"], S_VALUES.map((v) => [v, 1])),
  ...each(["memberOnly"], S_VALUES.map((v) => [v])),
  ...each(["memberSwitch", "subMember"], pairs(THREE)),
  ...each(["memberFlag"], pairs(FLAGS)),
  ...each(["memberHeld"], pairs(S_VALUES).map((t) => ({ t }))),
  ...pairs(S_VALUES).map((t) => ({ fn: "memberClosure", args: [t, ["x", "", "y"]] })),
  ...each(["undefField", "undefBound", "undefRet", "mergedUndef"], pairs([undefined, ...S_VALUES])),
  ...each(["nullField"], pairs([null, ...S_VALUES])),
  ...each(["bothField", "bothBound"], pairs([null, undefined, ...S_VALUES])),
  ...each(["elemField", "elemBound", "elemLet", "elemWide", "elemMaybe", "elemArg", "elemRet", "elemAlias", "elemChainedTag", "mergedElem"], lists(S_VALUES)),
  ...lists(S_VALUES).flatMap((xs) => [0, 1, 2, -1, Number.NaN].map((i) => ({ fn: "elemAt", args: [xs, i] }))),
  ...each(["elemOptional"], lists([undefined, ...S_VALUES])),
  ...each(["elemChained"], [undefined, ...lists(S_VALUES)]),
  ...each(["elemNested"], [[], ...S_VALUES.map((v) => [[v, 1]])]),
  ...each(["elemNestedBound"], [[], ...lists(S_VALUES).map((xs) => [xs]), ...S_VALUES.map((v) => [[S_VALUES[0], v]])]),
  ...each(["elemSwitch", "subElem"], lists(THREE)),
  ...pairs(S_VALUES).flatMap((t) => lists(S_VALUES).map((xs) => ({ fn: "whole", args: [t, xs] }))),
  ...RIGHTS.map((r) => ({ fn: "sharedMember", args: [[S_VALUES[2], r]] })),
  ...lists(RIGHTS).flatMap((rs) => lists(S_VALUES).map((ls) => ({ fn: "sharedElem", args: [ls, rs] }))),
  ...each(["textAt"], ["", "ab"]),
  ...each(["classMember", "classArg"], pairs(BOOMS)),
  ...each(["classElem"], lists(BOOMS)),
  // The predicate that lies tells the truth here.
  ...each(["liedMember"], pairs(S_VALUES.slice(0, 2))),
  ...each(["liedElem", "liedBound"], lists(S_VALUES.slice(0, 2))),
]

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return Number.isNaN(v) ? "TsLean.JsNum.nan" : `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, e)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "union") {
        const variant = decl.variants.find((x) => x.tag === (v as Record<string, unknown>)[decl.tagField])!
        return `(${ctorName(e.names, decl, variant.tag)} ${term(v, { k: "ref", decl: variant.record }, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted & { readonly refused: TsirModule }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const module = (path: string): TsirModule => program.modules.find((m) => m.path === path) as TsirModule
  const mod = module(REL)
  return { mod, refused: module(REFUSED), text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x)) ?? "undefined"

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

/** The unions a row returns have no `BEq` of their own: the guards compare them with a derived one. */
const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${derivingInstance("BEq", ["Union_S", "Union_Three"], e.text)}\n${guards.join("\n")}\n`

describe("an index read narrowed to a variant of a tagged union (T-P6-113)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node.
    expect([exports["memberField"]!([1, S_VALUES[0]]), exports["elemBound"]!([S_VALUES[0]]), exports["classArg"]!([1, BOOMS[0]])]).toEqual(["x", "xxx", "Plain"])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    // The lying predicates: Node returns the `B` itself, the model fails.
    for (const [fn, value] of [["liedMember", [1, S_VALUES[2]]], ["liedElem", [S_VALUES[2]]], ["liedBound", [S_VALUES[2]]]] as const) {
      expect(exports[fn]!(value)).toBe(S_VALUES[2])
      const param = e.mod.functions.find((f) => f.name === fn)!.params[0]!
      guards.push(`#guard (match (${fn} (ε := Empty) ${term(value, param.type, e)}).run with | some (.error (.model .unsupported)) => true | _ => false)`)
    }
    const outcome = await lean(probe(e, guards), { name: "IndexVariantNarrowingProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming another value is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "memberField", args: [[1, S_VALUES[0]]] }, "b", e)]), { name: "IndexVariantNarrowingControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("a value narrowed by a predicate to an intersection is refused whole, and at a field the member does not hold", { timeout: 300000 }, async () => {
    const e = await fixture()
    const { declarations } = translate([e.mod, e.refused])
    const messages = Object.fromEntries(e.refused.functions.filter((f) => f.name !== "isMore").map((f) => [f.name, declarations.get(f.id)]))
    expect(Object.keys(messages).sort()).toEqual(["elemKept", "elemMore", "elemWhole", "memberMore", "memberWhole"])
    for (const [name, outcome] of Object.entries(messages)) {
      const text = JSON.stringify(outcome)
      expect(text, name).toContain("TSL-E500")
      expect(text, name).toContain(name.endsWith("More") ? "`.more` of a value of the union `" : "has no emission as a value: only the `A` member's own fields")
    }
  })
})
