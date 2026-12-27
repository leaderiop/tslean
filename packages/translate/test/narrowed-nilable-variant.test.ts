import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-140: a place declared at an option of a tagged union (`U | undefined`, `U | null`, `U | null | undefined`), read
 * whole or for its tag after the checker narrowed `U` to one variant while a nil is still possible. The Lean value is still
 * the option of the declared union; its payload is taken through the union's `tsAs_<tag>`, each nil its own. Every row runs
 * the fixture function in Node and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/narrowed-nilable-variant"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const A = { _tag: "A", a: 5 }
const B = { _tag: "B", b: "bee" }
const PLAIN = { _tag: "Plain", n: 3 }
const OTHER = { _tag: "Other", m: "em" }
const THREE = [{ kind: "x", x: "ex" }, { kind: "y", y: 2 }, { kind: "z" }]
const UNDEF = [undefined, A, B]
const NULL = [null, A, B]
const BOTH = [null, undefined, A, B]
const over = (fns: readonly string[], values: readonly unknown[], ...rest: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v, ...rest] })))

const ROWS: readonly Row[] = [
  ...over(["rest", "value", "other", "chained", "negated", "again", "tagOr", "chosen", "switched", "written", "present"], UNDEF),
  ...over(["restNull", "valueNull"], NULL),
  ...over(["restBoth", "valueBoth", "noUndefined", "noNull", "noNullTag", "bound", "chainedBoth", "truthy", "isNil", "argument", "againNot", "writtenValue", "whole"], BOTH),
  ...[A, B].flatMap((d) => [...over(["orElse", "sameTagPresent", "sameTagLeft"], UNDEF, d), ...over(["orElseBoth"], BOTH, d)]),
  ...[true, false].flatMap((c) => over(["andTest"], UNDEF, c)),
  ...UNDEF.flatMap((v) => over(["sameTag"], UNDEF, v)),
  ...over(["flag"], [null, undefined, { ok: true, data: 9 }, { ok: false, error: "no" }]),
  ...over(["flagOff"], [undefined, { ok: true, data: 9 }, { ok: false, error: "no" }]),
  ...over(["declared"], [null, undefined, A]),
  ...over(["declaredIs"], [undefined, A]),
  ...over(["field", "fieldTag"], UNDEF.map((u) => ({ u, n: null, both: null }))),
  ...over(["fieldNull"], NULL.map((n) => ({ u: undefined, n, both: null }))),
  ...over(["fieldBoth", "fieldBothTag"], BOTH.map((both) => ({ u: undefined, n: null, both }))),
  ...over(["fieldOptional"], [{}, { opt: A }, { opt: B }].map((o) => ({ u: undefined, n: null, both: null, ...o }))),
  ...over(["linked", "linkedTag"], [undefined, { inner: A }, { inner: B }]),
  ...over(["member"], UNDEF.map((u) => [1, u])),
  ...over(["memberTag", "memberBoth"], BOTH.map((u) => [1, u])),
  ...over(["element", "elementTag"], [[], [A, B], [B]]),
  ...over(["boomTag", "boomField", "boomValue"], [undefined, PLAIN, OTHER]),
  ...[PLAIN, OTHER].flatMap((b) => over(["boomSame"], [undefined, PLAIN, OTHER], b)),
  ...over(["toTwo"], [undefined, ...THREE]),
  ...over(["toOne", "toOneTag"], [null, undefined, ...THREE]),
  ...over(["elementChained"], [undefined, [], [A, B], [B]]),
  ...over(["elementOptional"], [[], [undefined], [A, B], [B]]),
  ...over(["mapped", "looped"], [[], [undefined, A, B, A]]),
  // The predicate that lies tells the truth here.
  ...over(["lied", "liedTag"], [null, undefined, A]),
  ...over(["boomIs"], [null, undefined, PLAIN, OTHER]),
]
/** The functions only another one calls. */
const HELPERS = ["give", "lies"]

interface Emitted {
  readonly mod: TsirModule
  readonly refused: TsirModule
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
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as readonly unknown[])[i], t, e)).join(", ")})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "union") {
        const tag = (v as Record<string, unknown>)[decl.tagField]
        return `(.${String(tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record }, e)})`
      }
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, e)}`).join(", ")} }`
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, refused: program.modules.find((m) => m.path === REFUSED) as TsirModule, text: moduleText(mod).join("\n") }
}

const probe = (e: Emitted, guards: readonly string[]): string => [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, derivingInstance("BEq", ["Union_U", "Union_Three", "Union_Booms"], e.text), ...guards].join("\n")

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  const call = `(${row.fn} (ε := Empty) ${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

/** The emitted definition of `name`. */
const defOf = (text: string, name: string): string => new RegExp(`^def ${name} [\\s\\S]*?(?=\\n(?:def |end |--))`, "m").exec(text)![0]

describe("an option of a tagged union narrowed to one variant (T-P6-140)", () => {
  it("every row agrees with Node in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set([...ROWS.map((r) => r.fn), ...HELPERS])).toEqual(new Set(e.mod.functions.map((f) => f.name)))
    // The headline facts are Node's: each nil is kept, and only the tag of a nil is `undefined`.
    expect(BOTH.map((u) => exports["valueBoth"]!(u))).toEqual([null, undefined, A, undefined])
    expect(BOTH.map((u) => exports["restBoth"]!(u))).toEqual([undefined, undefined, "A", "b"])
    const outcome = await lean(probe(e, ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))), { name: "NarrowedNilableVariantProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a narrowing that is wrong is a model failure, never a value", { timeout: 900000 }, async () => {
    const e = await fixture()
    const failed = (fn: string): string => `#guard (match (${fn} (ε := Empty) ${term(B, e.mod.functions.find((f) => f.name === fn)!.params[0]!.type, e)}).run with | some (.ok _) => false | _ => true)`
    const outcome = await lean(probe(e, [failed("lied"), failed("liedTag")]), { name: "NarrowedNilableVariantLied" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard that gives `null` for `undefined`, or the wrong tag, is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "valueBoth", args: [undefined] }, null, e), guardFor({ fn: "rest", args: [A] }, "B", e)]), { name: "NarrowedNilableVariantControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(2)
  })

  it("the payload is narrowed once per read, and not where the checker narrowed nothing or only presence is tested", async () => {
    const { text } = await fixture()
    const narrowings = (name: string): number => (defOf(text, name).match(/tsAs_/g) ?? []).length
    for (const name of ["rest", "value", "restBoth", "valueBoth", "field", "linked", "member", "element", "boomTag"]) expect(narrowings(name), name).toBe(1)
    for (const name of ["whole", "negated", "isNil"]) expect(narrowings(name), name).toBe(0)
  })

  it("the tag of the variant is its literal, and a present tag is lifted to it explicitly", async () => {
    const { text } = await fixture()
    expect(defOf(text, "declared")).toMatch(/Option\.map \(fun _ => .*\) \(TsLean\.Nilable\.val\? a\)/)
    expect(defOf(text, "sameTagPresent")).toMatch(/\(some \([\w.]+\.tsTag v\)\) == /)
    expect(defOf(text, "sameTagLeft")).toMatch(/ == \(some \([\w.]+\.tsTag v\)\)/)
  })

  it("an intersection read whole, and a `||` of the variant and the union are refused, never emitted ill-typed; a second constant of each variant is read", async () => {
    const e = await fixture()
    const { declarations } = translate([e.mod, e.refused])
    const whole = "has no emission as a value: only the `A` member's own fields"
    for (const [name, reason] of [["kept", whole], ["more", whole], ["orFalsy", "no single Lean carrier"]] as const) {
      const outcome = JSON.stringify(declarations.get(e.refused.functions.find((f) => f.name === name)!.id))
      expect(outcome, name).toContain("TSL-E500")
      expect(outcome, name).toContain(reason)
    }
    expect(declarations.get(e.refused.functions.find((f) => f.name === "second")!.id)).toMatchObject({ status: "emitted" })
  })
})
