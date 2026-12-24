import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-145: `claims(s) ? s._tag : …`, where the predicate `claims` says `s` is the variant `A` and lies. The tag was
 * emitted as the literal `"A"`, a wrong value: Node reads `"B"`. It is read from the declared union's value
 * (`Union_S.tsTag`), or, where the receiver is stored at no union, it stays the literal, after the receiver is emitted.
 * Every row runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted
 * Lean, through the real compiler: Node's value, or a failure of the model where Node throws or the value is `FAILS`. */

const DIR = "packages/translate/test/fixtures/tag-of-a-claimed-variant"
const REL = `${DIR}/input.ts`

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const A = { _tag: "A", a: "x" }
const B = { _tag: "B", b: 3 }
const each = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))

/** The model gives Node's value: the predicate tells the truth on `A`, lies on `B`. */
const ROWS: readonly Row[] = [
  ...each(["localTag", "chained", "merged", "bound", "tested", "testedMerged", "switchedClaim", "checked"], [A, B]),
  ...each(["optional", "chainedOptional", "mergedOptional"], [A, B, undefined]),
  ...each(["always"], [A, B]),
  ...each(["field", "mergedField"], [{ s: A }, { s: B }]),
  ...each(["optionalField"], [{ s: A }, { s: A, o: A }, { s: A, o: B }]),
  ...each(["member", "mergedMember", "testedNot"], [[1, A], [1, B]]),
  ...each(["elem", "mergedElem", "testedElem"], [[], [A], [B, A]]),
  ...each(["alwaysElem"], [[A], [B, A]]),
  ...each(["looped"], [[], [A, B, A]]),
  ...[A, B].map((s) => ({ fn: "closure", args: [s, ["p", "q"]] })),
  ...each(["flag"], [{ ok: true, value: "v" }, { ok: false, code: 1 }]),
  ...each(["subUnion"], [{ kind: "x", x: "s" }, { kind: "y", y: 1 }, { kind: "z" }]),
  ...each(["switched"], [[1, { kind: "x", x: "s" }], [1, { kind: "y", y: 1 }], [1, { kind: "z" }]]),
  ...each(["classTag"], [{ _tag: "Plain", n: 1 }, { _tag: "Other", m: 2 }]),
  ...each(["destructured", "asserted", "testedAsserted", "called", "testedCall", "declared", "testedDeclared"], [A]),
  ...each(["declaredOptional"], [A, undefined]),
  ...each(["chainParam", "chainParamTested", "checkedParam", "checkedParamTested", "chainData"], [{ s: A }, { s: B }, undefined]),
  ...each(["chainField", "chainFieldTested", "checkedField", "checkedFieldTested", "checkedSwitch"], [{ hs: [], oh: { s: A } }, { hs: [], oh: { s: B } }, { hs: [] }]),
  ...each(["chainElem", "chainElemTested", "checkedElem", "checkedElemTested", "chainLength"], [{ hs: [{ s: A }] }, { hs: [{ s: B }, { s: A }] }, { hs: [] }]),
  ...each(["chainTwice"], [{ s: B, o: A }, { s: A, o: B }, { s: A }, undefined]),
  ...each(["chainOption"], [{ s: A }, { s: A, o: B }]),
  ...each(["chainTupleLength"], [[1, A]]),
  ...each(["chainCall"], [A, B]),
  ...each(["chainMergedData", "chainVariantCall", "chainDeclared"], [A]),
]

/** The model fails: Node throws on an absent value, or reads the tag of a value the model took whole as a variant it is not. */
const FAILS: readonly Row[] = [
  ...each(["always"], [undefined, null]),
  ...each(["alwaysElem"], [[]]),
  ...each(["destructured", "asserted", "testedAsserted"], [B]),
  // A data field of a variant the value is not: Node reads `undefined`.
  ...each(["chainMergedData"], [B]),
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

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}`) && o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const callOf = (row: Row, e: Emitted): string => {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  // A function that throws has the error type of its throw, any other is polymorphic in it.
  const error = e.text.includes(`def ${row.fn} {ε : Type}`) ? "(ε := Empty) " : ""
  return `(${row.fn} ${error}${fn.params.map((p, i) => term(row.args[i], p.type, e)).join(" ")})`
}
const shown = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === "number" && Number.isNaN(x) ? "NaN" : x)) ?? "undefined"

function guardFor(row: Row, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === row.fn)!
  return `-- ${row.fn}(${row.args.map(shown).join(", ")}) Node: ${shown(node)}\n#guard (match ${callOf(row, e)}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

const probe = (e: Emitted, guards: readonly string[]): string => `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`

describe("the tag of a value a type predicate narrowed (T-P6-145)", () => {
  it("every row is Node's tag or a model failure in the real Lean compiler, and every function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(e.mod.functions.map((f) => f.name).filter((n) => n in exports)))
    // The lies are real in Node.
    for (const [fn, arg] of [["chainParam", { s: B }], ["chainField", { hs: [], oh: { s: B } }], ["chainElem", { hs: [{ s: B }] }], ["localTag", B], ["field", { s: B }], ["member", [1, B]], ["elem", [B]], ["merged", B]] as const) expect(exports[fn]!(arg), fn).toBe("B")
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...row.args), e))
    for (const row of FAILS) {
      if (row.args[0] === B) expect(exports[row.fn]!(B), row.fn).toBe(row.fn === "testedAsserted" ? false : row.fn === "chainMergedData" ? undefined : "B")
      else expect(() => exports[row.fn]!(...row.args), row.fn).toThrow(TypeError)
      guards.push(`-- ${row.fn}(${row.args.map(shown).join(", ")}) fails\n#guard (match ${callOf(row, e)}.run with | some (.error (.model .unsupported)) => true | _ => false)`)
    }
    // A call whose result is declared at the variant runs before its tag is read.
    for (const fn of ["called", "testedCall", "chainVariantCall"]) {
      expect(() => exports[fn]!(B), fn).toThrow("no A")
      guards.push(`#guard (match ${callOf({ fn, args: [B] }, e)}.run with | some (.error (.model _)) => false | some (.error _) => true | _ => false)`)
    }
    const outcome = await lean(probe(e, guards), { name: "TagOfAClaimedVariantProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: a guard claiming the claimed variant's tag is rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const outcome = await lean(probe(e, [guardFor({ fn: "localTag", args: [B] }, "A", e)]), { name: "TagOfAClaimedVariantControl" })
    expect(outcome.status).not.toBe(0)
    expect(outcome.output).toContain("did not evaluate to `true`")
  })
})
