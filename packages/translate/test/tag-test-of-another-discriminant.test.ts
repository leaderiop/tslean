import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { runConstant } from "../src/model-run.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-158: `k._tag === "q"` where the union of `k` is discriminated by `kind`. The front writes `typeTest tagEq` for
 * every `x._tag === "…"`, and it was emitted as a test of the discriminant, a wrong value: Node answers `true` on
 * `{ kind: "x", _tag: "q" }`. The variant's own field `_tag` is compared, and the test on a value that may be any variant
 * is refused, as the read `k._tag` is. Every row runs the fixture function in Node (this process imports the fixture) and
 * becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/tag-test-of-another-discriminant"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const x = (tag: string) => ({ kind: "x", _tag: tag })
const KS: readonly unknown[] = [
  x("q"), x("r"), x("x"), { kind: "y", _tag: "q" }, { kind: "y", _tag: "y" }, { kind: "o" }, { kind: "o", _tag: "q" }, { kind: "o", _tag: "o" },
  { kind: "l", _tag: "q" }, { kind: "l", _tag: "r" }, { kind: "p", _tag: "q" }, { kind: "p", _tag: "p" }, { kind: "p", _tag: 1 },
  { kind: "u", _tag: "q" }, { kind: "u", _tag: "u" }, { kind: "u", _tag: null }, { kind: "z" },
]
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

const ROWS: readonly Row[] = [
  ...each(["narrowed", "negated", "reversed", "discriminantText", "branches", "optionalField", "literals", "primitives", "nullable", "switched"], KS),
  ...each(["present", "chained"], [...KS, undefined]),
  ...each(["claimed"], [x("q"), x("x"), { kind: "z" }]),
  ...each(["field", "heldOption"], [{ k: x("q") }, { k: x("x"), x: x("q") }, { k: { kind: "y", _tag: "q" }, x: x("x") }]),
  ...each(["member"], [[1, x("q")], [1, x("x")], [1, { kind: "y", _tag: "q" }]]),
  ...each(["elem", "elemAt"], [[], [x("q"), x("x"), x("q")], [x("x")], [{ kind: "y", _tag: "q" }]]),
  ...each(["flag"], [{ ok: true, _tag: "q" }, { ok: true, _tag: "r" }, { ok: false, _tag: "r" }, { ok: false, _tag: "q" }]),
  ...each(["declared"], [x("q"), x("x")]),
  ...each(["declaredUndef", "declaredNot"], [x("q"), x("x"), undefined]),
  ...each(["declaredNull"], [x("q"), x("x"), null]),
  ...each(["declaredBoth"], [x("q"), x("x"), undefined, null]),
  ...each(["declaredOptionalField"], [{ kind: "o", _tag: "q" }, { kind: "o", _tag: "o" }, { kind: "o" }, undefined]),
  ...each(["declaredPrimitives"], [{ kind: "p", _tag: "q" }, { kind: "p", _tag: "p" }, { kind: "p", _tag: 1 }, undefined]),
  ...each(["declaredNullable"], [{ kind: "u", _tag: "q" }, { kind: "u", _tag: "u" }, { kind: "u", _tag: null }, undefined]),
  ...each(["called"], ["q", "x"]),
  ...each(["sharedByKind"], [{ kind: "m", _tag: "A" }, { kind: "n", _tag: "A" }, { kind: "n", _tag: "n" }]),
  ...each(["sharedByTag", "sharedTwice"], [{ kind: "m", _tag: "A" }, { _tag: "B", b: 1 }]),
  ...each(["sharedDeclared"], [{ kind: "m", _tag: "A" }]),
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
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "lit":
      return term(v, typeof v === "string" ? { k: "str" } : { k: "bool" }, e)
    case "array":
      return `[${(v as unknown[]).map((item) => term(item, type.elem, e)).join(", ")}]`
    case "tuple":
      return `(${type.elems.map((t, i) => term((v as unknown[])[i], t, e)).join(", ")})`
    case "option":
      if (type.none === "both") return v === undefined ? "TsLean.Nilable.undef" : v === null ? "TsLean.Nilable.null" : `(TsLean.Nilable.val ${term(v, type.some, e)})`
      return v === undefined || v === null ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "enum") return term(v, { k: "str" }, e)
      if (decl?.k === "typeofUnion") return `(.${typeof v} ${term(v, { k: typeof v === "string" ? "str" : "num" }, e)})`
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], f.optional && f.type.k !== "option" ? { k: "option", some: f.type, none: "undef" } : f.type, e)}`).join(", ")} }`
      if (decl?.k === "union") {
        const variant = decl.variants.find((d) => d.tag === (v as Record<string, unknown>)[decl.tagField])!
        return `(${ctorName(e.names, decl, variant.tag)} ${term(v, { k: "ref", decl: variant.record }, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

const extracted = async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  return (file: string): TsirModule => program.modules.find((m) => m.path === `${DIR}/${file}`) as TsirModule
}
const nodeOf = async (file: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, DIR, file)).href)) as Record<string, unknown>

async function fixture(): Promise<Emitted> {
  const mod = (await extracted())("input.ts")
  expect([...translate([mod]).declarations.values()].filter((d) => d.status !== "emitted")).toEqual([])
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const callOf = (row: Row, e: Emitted): string => {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that throws has the error type of its throw, any other is polymorphic in it.
  const error = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  return `(${row.fn} ${error}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
}
const shown = (v: unknown): string => JSON.stringify(v) ?? "undefined"

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${callOf(row, e)}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("a `_tag` test on a union that another field discriminates (T-P6-158)", () => {
  it("every row is Node's value in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await nodeOf("input.ts")) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The wrong values were `false` here, and `true` on the discriminant's own text.
    expect([exports["narrowed"]!(x("q")), exports["declaredUndef"]!(x("q")), exports["declaredUndef"]!(x("x"))]).toEqual([true, true, false])
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    // A predicate that claims `x` of a `y`: the model fails.
    guards.push(`#guard (match ${callOf({ fn: "claimed", args: [{ kind: "y", _tag: "q" }] }, e)}.run with | some (.error (.model .unsupported)) => true | _ => false)`)
    // A call whose result is tested runs first.
    expect(() => exports["called"]!("")).toThrow("empty")
    guards.push(`#guard (match ${callOf({ fn: "called", args: [""] }, e)}.run with | some (.error (.model _)) => false | some (.error _) => true | _ => false)`)
    const outcome = await lean(probe(e, guards), { name: "TagTestOfAnotherDiscriminantProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming the discriminant is compared is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "narrowed", args: [x("q")] }, false, e)]), { name: "TagTestOfAnotherDiscriminantControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })

  it("a value that may be any variant is refused, as the read of the field is", { timeout: 300000 }, async () => {
    const refused = [...translate([(await extracted())("refused.ts")]).declarations.values()].flatMap((d) => (d.status === "refused" ? [[d.id.split("#")[1], d.detail] as const] : []))
    const whole = "`._tag` of a value of the union `K` has no emission: the union is discriminated by `kind`"
    const messages = new Map(refused)
    for (const fn of ["whole", "wholeNot", "option", "optionBoth", "present", "read"]) expect(messages.get(fn), fn).toContain(whole)
    expect(messages.get("merged")).toContain("an intersection of its `x` member")
    expect(messages.size).toBe(7)
  })

  it("the reference run of a constant's initialiser reads `_tag`", { timeout: 300000 }, async () => {
    const mod = (await extracted())("constants.ts")
    const exports = await nodeOf("constants.ts")
    const program = indexProgram([mod])
    const values = mod.constants.map((c) => [c.name, runConstant(c, program).value] as const)
    expect(values).toEqual(Object.entries(exports).map(([name, value]) => [name, value]))
    expect(Object.fromEntries(values)).toEqual({ holds: true, holdsNot: false, discriminant: false, absent: false, held: true })
  })
})
