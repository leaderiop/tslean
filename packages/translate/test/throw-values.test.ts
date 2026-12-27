import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { FORM_REFUSALS, fromJson, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { compareValues } from "../../drt/src/compare.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const codec = valueCodec(typeTable([]))

/** T-P2-39: a value thrown under the opaque error carrier `TsLean.TslValue`
 * is its `tsl-value/0` encoding (`throw 7` emitted `throwJs (JsNum.int 7)`,
 * which does not elaborate against `TslValue`); a variant record thrown where
 * its union is the declared error type takes the union's constructor; a value
 * with no encoding in the library is refused (`TSL-E509`). Real Lean against
 * FRESH Node runs: a returned value is compared with Node's, a thrown one with
 * the JSON the DRT's own encoder (`encodeUntyped`, the harness that captures a
 * JavaScript throw) gives Node's thrown value. */

const DIR = "packages/translate/test/fixtures/throw-values"
const REL = `${DIR}/input.ts`

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

interface Row {
  readonly fn: string
  readonly args: readonly number[]
}

const ROWS: readonly Row[] = [
  { fn: "numThrower", args: [0] },
  { fn: "numThrower", args: [5] },
  { fn: "strThrower", args: [-1] },
  { fn: "strThrower", args: [2] },
  { fn: "boolThrower", args: [101] },
  { fn: "boolThrower", args: [1] },
  { fn: "listThrower", args: [101] },
  { fn: "undefThrower", args: [101] },
  { fn: "undefThrower", args: [3] },
  { fn: "catchNum", args: [0] },
  { fn: "catchNum", args: [4] },
  // T-VAL-05: records, unions and lists of records, thrown under the opaque carrier
  { fn: "optionalListThrower", args: [60] },
  { fn: "optionalListThrower", args: [7] },
  { fn: "optionalListThrower", args: [0] },
  { fn: "unionListThrower", args: [6] },
  { fn: "unionListThrower", args: [0] },
  { fn: "nestedUnionThrower", args: [4] },
  { fn: "nestedUnionThrower", args: [0] },
  { fn: "recordListThrower", args: [9] },
  { fn: "recordListThrower", args: [0] },
  // F4 (M17): the tag field of a thrown union is the declared one (`kind`), not `_tag`
  { fn: "kindListThrower", args: [3] },
  { fn: "kindListThrower", args: [0] },
  // T-VAL-07: tuples thrown under the opaque carrier, each encoded by its form and compared with Node's capture
  { fn: "pairThrower", args: [5] },
  { fn: "pairThrower", args: [0] },
  { fn: "nestedPairThrower", args: [3] },
  { fn: "nestedPairThrower", args: [0] },
  { fn: "unionTupleThrower", args: [4] },
  { fn: "unionTupleThrower", args: [-4] },
  { fn: "unionTupleThrower", args: [0] },
  { fn: "recordTupleThrower", args: [2] },
  { fn: "recordTupleThrower", args: [0] },
  { fn: "listOfTuplesThrower", args: [6] },
  { fn: "listOfTuplesThrower", args: [0] },
  { fn: "optionTupleThrower", args: [2] },
  { fn: "optionTupleThrower", args: [7] },
  { fn: "optionTupleThrower", args: [0] },
  { fn: "singleThrower", args: [8] },
  { fn: "singleThrower", args: [0] },
  { fn: "catchPair", args: [3] },
  { fn: "catchPair", args: [0] },
  // T-P6-279 (B4): what the Lean record leaves out, beside its fields, in every place a record can be of a thrown value
  ...["constantThrower", "otherConstantThrower", "onlyConstantThrower", "constantTupleThrower", "constantInRecordThrower", "constantUnionThrower", "constantVariantThrower"].flatMap((fn) => [{ fn, args: [3] }, { fn, args: [0] }]),
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const generic = new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
  return { mod, generic }
}

describe("thrown values under the opaque error carrier (T-P2-39)", () => {
  it("every thrown and returned value agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards: string[] = []
    let thrown = 0
    for (const row of ROWS) {
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(num).join(" ")})`
      try {
        const value = exports[row.fn]!(...row.args) as number
        guards.push(`-- ${row.fn}(${row.args.join(", ")}) — Node returns ${value}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(value)}) | _ => false)`)
      } catch (error) {
        thrown++
        // The DRT captures a thrown value with `encodeUntyped` (no type guidance
        // for an opaque throw, `packages/drt/src/tsrunner.ts`).
        const json = JSON.stringify(toJson(codec.encodeUntyped(error)))
        guards.push(`-- ${row.fn}(${row.args.join(", ")}) — Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`)
      }
    }
    expect(thrown).toBe(27)
    // `variantThrower` throws the union's constructor: its declared carrier.
    const variant = `-- variantThrower(3) — Node throws { _tag: "A", n: 3 }\n#guard (match (variantThrower (TsLean.JsNum.int 3)).run with | some (.error (.thrown (.A r))) => decide (r.n = TsLean.JsNum.int 3) | _ => false)\n#guard (match (variantThrower (TsLean.JsNum.int 0)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 0) | _ => false)`
    expect(() => exports.variantThrower!(3)).toThrow()
    expect(exports.variantThrower!(0)).toBe(0)
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n${variant}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toContain("throwJs (TsLean.Oracle.encNum (TsLean.JsNum.int 7))")
    // The encoder of a record with constants only reads nothing of its argument, and says so to the linter of Lean.
    expect(emitted).toMatch(/def encS_\S+ \(_x : [^\n]*\n\s*TsLean\.TslValue\.recV \(\[\("type", /)
  })

  it("texts that differ and compare equal: a thrown union's key order (Lean: tag first, then declared order; Node: insertion order) and an optional field holding undefined (Node keeps it, Lean omits it) (F1, F5)", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    // [function, the value in the order Lean emits it: tag, then the declared fields]
    const rows: readonly (readonly [string, unknown])[] = [
      ["permutedUnionThrower", [{ kind: "P1", n: 3, m: 4 }, { kind: "P2", k: "x" }]],
      ["frontUnionThrower", [{ kind: "Q1", m: 4, n: 3 }, { kind: "Q2", k: "x" }]],
      // F5: not an order difference but the same kind of one: Node keeps `z: undefined`, Lean omits the field
      ["undefFieldThrower", [{ x: 3 }]],
    ]
    const guards: string[] = []
    for (const [fn, inLeanOrder] of rows) {
      let nodeValue: unknown
      try {
        exports[fn]!(3)
      } catch (error) {
        nodeValue = error
      }
      const node = codec.encodeUntyped(nodeValue)
      const leanText = JSON.stringify(toJson(codec.encodeUntyped(inLeanOrder)))
      // The point of the test: the two texts ARE different (insertion order is not declared order) ...
      expect(JSON.stringify(toJson(node)), fn).not.toBe(leanText)
      // ... and the comparator, which compares a record's fields by name, calls them equal.
      expect(compareValues(node, fromJson(JSON.parse(leanText)), null, typeTable([])), fn).toBeNull()
      guards.push(`#guard (match (${fn}${generic.has(fn) ? " (ε := Empty)" : ""} (TsLean.JsNum.int 3)).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(leanText)} | _ => false)`)
    }
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a union under a map value, an option or a tuple is thrown structurally too: the tag field in front, never {variant} (F4: hand-built TSIR, the front end refuses a non-empty Map)", { timeout: 600000 }, async () => {
    const NUM = { k: "num" } as const
    const STR = { k: "str" } as const
    const span = { file: "t.ts", start: 0, end: 0, line: 1, column: 1 }
    const rec = (name: string, fields: readonly (readonly [string, unknown])[]) => ({ k: "record", id: `t:t.ts#${name}`, name, exact: true, fields: fields.map(([n, type]) => ({ name: n, type, optional: false, readonly: false })) }) as never
    const types = [
      rec("UA", [["n", NUM]]),
      rec("UB", [["s", STR]]),
      { k: "union", id: "t:t.ts#U", name: "U", tagField: "kind", variants: [{ tag: "A", record: "t:t.ts#UA" }, { tag: "B", record: "t:t.ts#UB" }] } as never,
    ]
    const U = { k: "ref", decl: "t:t.ts#U" } as never
    const shapes = [
      { name: "inMap", type: { k: "map", key: STR, value: U } as never, arg: `(TsLean.JsMap.ofEntries [(TsLean.JsKey.str (TsLean.JsString.ofString "k"), TsLeanCorpus.T.Union_U.A ({ n := TsLean.JsNum.int 1 } : TsLeanCorpus.T.Record_UA))] : TsLean.JsMap TsLeanCorpus.T.Union_U)`, node: new Map([["k", { kind: "A", n: 1 }]]), encoder: "(TsLean.Oracle.encMap TsLeanCorpus.T.Codec.encS_Union_U)" },
      { name: "inOption", type: { k: "option", some: U, none: "undef" } as never, arg: `(some (TsLeanCorpus.T.Union_U.B ({ s := TsLean.JsString.ofString "x" } : TsLeanCorpus.T.Record_UB)))`, node: { kind: "B", s: "x" }, encoder: "(TsLean.Oracle.encOption TsLeanCorpus.T.Codec.encS_Union_U)" },
      { name: "inTuple", type: { k: "tuple", elems: [NUM, U], readonly: false } as never, arg: `(TsLean.JsNum.int 2, TsLeanCorpus.T.Union_U.A ({ n := TsLean.JsNum.int 1 } : TsLeanCorpus.T.Record_UA))`, node: [2, { kind: "A", n: 1 }], encoder: "TsLeanCorpus.T.Codec.encS_Union_U" },
    ] as const
    const mod = moduleOf("t.ts", {
      types,
      functions: shapes.map((sh) => functionOf("t.ts", sh.name, {
        params: { t: sh.type },
        result: NUM,
        body: [{ k: "throw", value: { k: "var", ref: "l:t", type: sh.type, span } }, { k: "return", value: { k: "lit", value: 0, type: NUM, span } }] as never,
        throws: sh.type,
      })),
    })
    const translation = translate([mod])
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toContain("TSL-E509")
    // The three terms the typed flavour would spell are absent; each structural one is present.
    for (const sh of shapes) {
      expect(emitted, sh.name).toContain(sh.encoder)
      expect(emitted, sh.name).not.toContain(sh.encoder.replace("encS_Union_U", "enc_Union_U"))
    }
    const guards = shapes.map((sh) => {
      const json = JSON.stringify(toJson(codec.encodeUntyped(sh.node)))
      return `#guard (match (${sh.name} ${sh.arg}).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`
    })
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translation.modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a thrown value whose type has no form is refused TSL-E509 with the codec's own reason, never emitted ill-typed", async () => {
    const { mod } = await fixture()
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain(`-- TSL-E509: function nullThrower: ${FORM_REFUSALS.null}`)
    expect(emitted).not.toMatch(/def nullThrower/)
    // the records, unions and tuples T-P2-39 refused are emitted
    expect(emitted).not.toMatch(/-- TSL-E509: function (recordListThrower|optionalListThrower|unionListThrower|nestedUnionThrower)/)
    expect(emitted).toMatch(/def recordListThrower/)
  })

  it("a tuple with an optional member or no member (TSL-E115, C09.19) is refused by the front end and never reaches the throw encoding (T-VAL-07)", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const refused = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#`))
    expect(refused.length).toBeGreaterThan(0)
    // [declaration, the refusal code]: the optional member by kind; the type `[]` because the mapper takes no tuple without members (the adapter answers the panic of the checker on its literal, T-P6-326)
    const expected: Record<string, string> = { optionalPairThrower: "TSL-E115", emptyThrower: "TSL-E115" }
    expect(refused.map((o) => o.decl.split("#")[1]).sort()).toEqual(Object.keys(expected).sort())
    for (const o of refused) {
      expect(o.status, o.decl).toBe("refused")
      expect(o.codes, o.decl).toEqual([expected[o.decl.split("#")[1]!]])
    }
    expect(program.modules.find((m) => m.path === `${DIR}/refused.ts`)?.functions ?? []).toEqual([])
    // every fixed tuple of input.ts is extracted and emitted, none refused
    const emitted = moduleText((await fixture()).mod).join("\n")
    for (const fn of ["pairThrower", "nestedPairThrower", "unionTupleThrower", "recordTupleThrower", "optionTupleThrower", "listOfTuplesThrower", "singleThrower", "catchPair"]) {
      expect(emitted, fn).toMatch(new RegExp(`def ${fn}\\b`))
      expect(emitted, fn).not.toContain(`TSL-E509: function ${fn}`)
    }
  })
})
