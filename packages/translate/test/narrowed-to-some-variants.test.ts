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

/** T-P6-164: a read of a tagged union the checker narrowed to several of its variants (`u` after `u.k !== "b"`) is taken to
 * the union of those variants, a false predicate a model failure; and a value of that union lands at a union that holds
 * all its variants. Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard`
 * on the emitted Lean, in the real compiler. */

const DIR = "packages/translate/test/fixtures/narrowed-to-some-variants"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The predicate is false of a kept element: Node returns it, the model fails. */
  readonly lied?: true
}

const u = undefined
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))
const lied = (fn: string, v: unknown): Row => ({ fn, args: [v], lied: true })

const A = { k: "a", n: 1 }
const B = { k: "b", s: "xy" }
const C = { k: "c", n: 3 }
const SHAPES = [A, B, C]
const RESTS = [A, C]
const LISTS = [[], [A], [B], [B, C], [C, B, A, B]]
const REST_LISTS = [[], [A], [C, A, C]]
const LEAF = { _tag: "Leaf", n: 7 }
const NIL = { _tag: "Nil" }
const TREES = [LEAF, NIL, { _tag: "Node", l: { _tag: "Node", l: LEAF } }]

const ROWS: readonly Row[] = [
  ...each(["rest", "wide", "pass", "afterReturn", "named", "inferred", "retagged", "switched", "narrowedTwice", "closed"], SHAPES),
  ...each(["tag", "assigned", "whole", "again", "wholeArgument"], RESTS),
  ...each(["field", "fieldPassed", "fieldTag"], SHAPES.map((shape) => ({ shape }))),
  ...each(["fieldBehind"], [{}, ...SHAPES.map((shape) => ({ held: { shape } }))]),
  ...each(["optionalField"], [{}, ...SHAPES.map((shape) => ({ shape }))]),
  ...each(["nilableField"], [u, null, ...SHAPES].map((shape) => ({ shape }))),
  ...each(["member"], SHAPES.map((s) => ["t", s])),
  ...each(["optionalMember"], [u, ...SHAPES].map((s) => ["t", s])),
  ...each(["element", "elementKept", "each", "wideList", "wholeFound"], LISTS),
  ...each(["tagTest", "tagRead"], TREES),
  ...each(["notLeaf"], TREES.slice(1)),
  ...each(["tagOption"], [u, ...TREES]),
  ...each(["tagTestField"], TREES.map((t) => ({ t }))),
  ...each(["option", "optionStays", "optionWhole", "tested"], [u, ...SHAPES]),
  ...each(["optionPassed"], [null, ...SHAPES]),
  ...each(["bothStay", "bothRemoved"], [u, null, ...SHAPES]),
  ...each(["wholeList", "wholeParameter"], REST_LISTS),
  ...each(["wholeOption", "wholeBoth"], [u, ...RESTS]),
  ...each(["wholeField"], RESTS.map((rest) => ({ rest }))),
  // A predicate that is false of nothing it keeps, then of the value.
  ...each(["liedLocal", "liedWhole", "liedOption"], [A, C]),
  ...["liedLocal", "liedOption"].map((fn) => lied(fn, B)),
  // Returned as the whole union, it is the value of the place it is read from.
  ...each(["liedWhole"], [B]),
  ...each(["liedOption"], [u]),
  ...each(["liedField"], [{ shape: A }, { shape: C }]),
  lied("liedField", { shape: B }),
  ...each(["liedMember"], [["t", A], ["t", C]]),
  lied("liedMember", ["t", B]),
  // The tag read is the stored value's, so a false predicate is answered as in Node.
  ...each(["liedTag"], SHAPES),
  ...each(["liedTagTest"], TREES),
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
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
    case "lit":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, e)).join(", ")})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.type, e)}`).join(", ")} }`
      if (decl?.k === "union") {
        const tag = (v as Record<string, string | boolean>)[decl.tagField]!
        return `(${ctorName(e.names, decl, tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (x === undefined ? "undefined" : x))

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const err = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  const call = `(${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  const arm = row.lied === true ? "some (.error (.model .unsupported)) => true" : `some (.ok v) => v == ${term(node, fn.result, e)}`
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${call}.run with | ${arm} | _ => false)`
}

/** The unions the functions return, and a record that holds one, derive no `BEq`: the guards compare them with one derived
 * here. */
const probe = (e: Emitted, guards: readonly string[]): string => {
  const compared = e.mod.types.flatMap((t) => ((t.k === "union" && t.tagField === "k") || t.name === "Whole" ? [e.names.ref(t.id, t.k)] : []))
  return `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${derivingInstance("BEq", compared, e.text)}\n${guards.join("\n")}\n`
}

describe("a union narrowed to some of its variants (T-P6-164)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The headline rows are real in Node, and a false predicate keeps the value there.
    expect([exports["rest"]!(A), exports["wide"]!(B), exports["pass"]!(C), exports["wideList"]!([C, B, A])]).toEqual([A, null, 2, [C, A]])
    expect([exports["liedLocal"]!(B), exports["liedTag"]!(B)]).toEqual([B, "b"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "NarrowedToSomeVariantsProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming another variant, and one claiming that a false predicate returns, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const guards = [guardFor({ fn: "wide", args: [A] }, { k: "c", n: 1 }, e), guardFor({ fn: "liedLocal", args: [B] }, A, e)]
    for (const guard of guards) {
      const outcome = await lean(probe(e, [guard]), { name: "NarrowedToSomeVariantsControl" })
      expectRejected(outcome, FALSE_GUARD)
      expect(outcome.output).toContain("did not evaluate to `true`")
    }
  })

  it("a narrowing or a landing the model does not have is refused, never emitted at the wrong type", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const translation = translate([program.modules.find((m) => m.path === `${DIR}/refused.ts`)!])
    const outcomeOf = (fn: string): unknown => translation.declarations.get(`v:${DIR}/refused.ts#${fn}`)
    const narrowing = expect.stringContaining("a value of the union `Loose` narrowed to the union")
    for (const fn of ["other", "otherField", "otherElement", "otherOption"]) expect(outcomeOf(fn), fn).toMatchObject({ status: "refused", code: "TSL-E500", detail: narrowing })
    for (const fn of ["recursiveWhole", "missingVariant", "insideMap"]) expect(outcomeOf(fn), fn).toMatchObject({ status: "refused", code: "TSL-E512", detail: expect.stringContaining("has no conversion") })
  })
})
