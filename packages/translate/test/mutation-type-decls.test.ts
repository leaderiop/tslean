import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/index.ts"

/** In-process coverage of the type-declaration emitter (`src/type-decls.ts`) for the Stryker run (T-P2-65).
 * The same behaviour is covered by `alias-groups.test.ts` and `recursive.test.ts`, but those compile with Lean and
 * are SPAWNING_TESTS, so the mutation run leaves them out. Each case states an emitter rule:
 * - alias-only recursion through ANY container (option, set, tuple, map key or value, fn param or result, or a
 *   second alias) is refused with TSL-E503 and an opaque placeholder; the outcome records the refusal;
 * - a non-recursive alias is an `abbrev` of its target, and its outcome is emitted;
 * - an alias on a recursive group is expanded inside every container of the members that mention it, then emitted
 *   after the group;
 * - an optional field of a recursive record is `Option`-wrapped exactly once. */
const P = "m.ts"
const id = (name: string): `t:${string}#${string}` => `t:${P}#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
const STR: TsirType = { k: "str" }
const NUM: TsirType = { k: "num" }
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const fn = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null })
const record = (name: string, fields: readonly [string, TsirType, boolean?][]): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([n, type, optional]) => ({ name: n, type, optional: optional ?? false })), exact: true }) as TsirTypeDecl
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id(name), name, target }) as TsirTypeDecl
const run = (types: readonly TsirTypeDecl[]) => translate([{ path: P, types, functions: [], constants: [], externals: [], assumptions: [] } as unknown as TsirModule])
/** The module's type block, as `translate()` wrote it (without the header comment). */
const text = (types: readonly TsirTypeDecl[]): string => {
  const t = run(types)
  const identity = t.modules.get(P)!
  const lines = t.files[identity.file]!.split("\n")
  return lines.slice(lines.findIndex((l) => l.startsWith("namespace ")) + 2, lines.indexOf(`end ${identity.lean}`)).join("\n")
}
/** A field that no shape has, so its record stays a declaration of the module, also in a cycle (T-P6-458). */
const LOST: readonly [string, TsirType] = ["lost", ref("Nowhere")]
const LOST_LINE = "lost : TsLeanCorpus.M.Record_Nowhere"
const E503 = (name: string): string =>
  `-- TSL-E503: type alias ${name} is recursive through aliases and containers only; that denotes no inductive family and is not emitted\nopaque Alias_${name} : Type`

describe("alias-only recursion through each container is refused (TSL-E503)", () => {
  const containers: Record<string, TsirType> = {
    array: array(ref("J")),
    option: option(ref("J")),
    set: { k: "set", elem: ref("J") },
    "tuple (second element)": { k: "tuple", elems: [NUM, ref("J")], readonly: true },
    "map key": { k: "map", key: ref("J"), value: NUM },
    "map value": { k: "map", key: STR, value: ref("J") },
    "fn parameter (second)": fn([NUM, ref("J")], NUM),
    "fn result": fn([NUM], ref("J")),
  }
  for (const [where, target] of Object.entries(containers)) {
    it(`through the ${where}`, () => {
      expect(text([alias("J", target)])).toBe(E503("J"))
      const outcome = run([alias("J", target)]).declarations.get(id("J"))!
      expect(outcome).toMatchObject({ status: "refused", code: "TSL-E503", kind: "type" })
      expect(outcome.status === "refused" && outcome.detail).toBe("type alias J is recursive through aliases and containers only; that denotes no inductive family and is not emitted")
    })
  }

  it("two aliases that reach each other are both refused, in declaration order", () => {
    expect(text([alias("J", array(ref("K"))), alias("K", array(ref("J")))])).toBe(`${E503("J")}\n${E503("K")}`)
  })

  it("the refusal comment line is the outcome's line", () => {
    const t = run([alias("J", array(ref("J")))])
    const outcome = t.declarations.get(id("J"))!
    const lines = t.files[t.modules.get(P)!.file]!.split("\n")
    expect(lines[outcome.leanLine - 1]).toMatch(/^-- TSL-E503: type alias J /)
  })
})

describe("aliases that are not alias-only recursive are emitted", () => {
  it("a non-recursive alias is an abbrev of its target, and its outcome is emitted", () => {
    expect(text([alias("A", array(NUM))])).toBe("abbrev Alias_A := (List TsLean.JsNum)")
    expect(run([alias("A", array(NUM))]).declarations.get(id("A"))).toMatchObject({ status: "emitted", lean: "TsLeanCorpus.M.Alias_A" })
  })

  it("an alias that mentions a different alias (no cycle) is emitted after its dependency", () => {
    expect(text([alias("B", array(ref("A"))), alias("A", array(NUM))])).toBe(
      ["abbrev Alias_A := (List TsLean.JsNum)", "abbrev Alias_B := (List TsLeanCorpus.M.Alias_A)"].join("\n"),
    )
  })

  it("an alias on a record cycle is expanded inside every container kind of the member, then emitted after it", () => {
    const tree = record("T", [
      ["s", { k: "set", elem: ref("X") }],
      ["o", option(ref("X"))],
      ["t", { k: "tuple", elems: [ref("X"), NUM], readonly: true }],
      ["m", { k: "map", key: STR, value: ref("X") }],
      ["f", fn([ref("X")], ref("X"))],
      LOST,
    ])
    expect(text([tree, alias("X", array(ref("T")))])).toBe(
      [
        "structure Record_T where",
        "  s : TsLean.JsSet",
        "  o : (Option (List TsLeanCorpus.M.Record_T))",
        "  t : ((List TsLeanCorpus.M.Record_T) × TsLean.JsNum)",
        "  m : (TsLean.JsMap (List TsLeanCorpus.M.Record_T))",
        "  f : ((List TsLeanCorpus.M.Record_T) → TsLean.JsResult TsLean.TslValue (List TsLeanCorpus.M.Record_T))",
        `  ${LOST_LINE}`,
        "abbrev Alias_X := (List TsLeanCorpus.M.Record_T)",
      ].join("\n"),
    )
    const t = run([tree, alias("X", array(ref("T")))])
    expect(t.declarations.get(id("X"))).toMatchObject({ status: "emitted" })
    expect(t.declarations.get(id("T"))).toMatchObject({ status: "emitted" })
  })

  it("an alias chained through a second alias on a record cycle is expanded transitively", () => {
    const out = text([record("T", [["k", ref("X")], LOST]), alias("X", ref("Y")), alias("Y", array(ref("T")))])
    expect(out.split("\n").slice(0, 2)).toEqual(["structure Record_T where", "  k : (List TsLeanCorpus.M.Record_T)"])
    expect(out).toContain("abbrev Alias_X := ")
    expect(out).toContain("abbrev Alias_Y := (List TsLeanCorpus.M.Record_T)")
  })
})

describe("recursive records", () => {
  it("an optional field is wrapped in Option once; an optional option field is not wrapped again", () => {
    const out = text([record("N", [["next", ref("N"), true], ["v", option(NUM), true], ["w", NUM], LOST])])
    expect(out).toBe(
      ["structure Record_N where", "  next : (Option TsLeanCorpus.M.Record_N)", "  v : (Option TsLean.JsNum)", "  w : TsLean.JsNum", `  ${LOST_LINE}`].join("\n"),
    )
  })

  it("a single recursive record derives nothing (no `deriving` line)", () => {
    expect(text([record("L", [["tail", option(ref("L"))], LOST])])).toBe(`structure Record_L where\n  tail : (Option TsLeanCorpus.M.Record_L)\n  ${LOST_LINE}`)
    const shape = run([record("L", [["tail", option(ref("L"))]])]).files["TsLeanCorpus/Shapes.lean"]!
    expect(shape).toMatch(/^structure (Shape_tail_\w+) where\n {2}tail : \(Option TsLeanCorpus\.Shapes\.\1\)\n\n/m)
    expect(shape.slice(shape.indexOf("structure Shape_"))).not.toContain("deriving")
  })

  it("two mutually recursive records form one mutual block, members indented, in declaration order", () => {
    const out = text([record("A", [["b", option(ref("B"))]]), record("B", [["a", option(ref("A"))], LOST])])
    expect(out).toBe(
      [
        "mutual",
        "  structure Record_A where",
        "    b : (Option TsLeanCorpus.M.Record_B)",
        "  structure Record_B where",
        "    a : (Option TsLeanCorpus.M.Record_A)",
        `    ${LOST_LINE}`,
        "end",
      ].join("\n"),
    )
  })
})
