import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { FORM_REFUSALS, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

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
  // T-VAL-05: records, unions, tuples and lists of records, thrown under the opaque carrier
  { fn: "optionalListThrower", args: [60] },
  { fn: "optionalListThrower", args: [7] },
  { fn: "optionalListThrower", args: [0] },
  { fn: "unionListThrower", args: [6] },
  { fn: "unionListThrower", args: [0] },
  { fn: "nestedUnionThrower", args: [4] },
  { fn: "nestedUnionThrower", args: [0] },
  { fn: "recordListThrower", args: [9] },
  { fn: "recordListThrower", args: [0] },
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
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
    expect(thrown).toBe(10)
    // `variantThrower` throws the union's constructor: its declared carrier.
    const variant = `-- variantThrower(3) — Node throws { _tag: "A", n: 3 }\n#guard (match (variantThrower (TsLean.JsNum.int 3)).run with | some (.error (.thrown (.A r))) => decide (r.n = TsLean.JsNum.int 3) | _ => false)\n#guard (match (variantThrower (TsLean.JsNum.int 0)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 0) | _ => false)`
    expect(() => exports.variantThrower!(3)).toThrow()
    expect(exports.variantThrower!(0)).toBe(0)
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n${variant}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toContain("throwJs (TsLean.Oracle.encNum (TsLean.JsNum.int 7))")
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

  it("a tuple thrown under the opaque carrier is its array encoding (hand-built TSIR: the front end admits tuples with T-CHK-06)", { timeout: 600000 }, async () => {
    const NUM = { k: "num" } as const
    const STR = { k: "str" } as const
    const BOOL = { k: "bool" } as const
    const span = { file: "t.ts", start: 0, end: 0, line: 1, column: 1 }
    const tuple = (elems: readonly unknown[]) => ({ k: "tuple", elems, readonly: false }) as never
    const shapes = [
      { name: "pair", type: tuple([NUM, STR]), args: "(TsLean.JsNum.int 3, TsLean.JsString.ofString \"x\")", node: [3, "x"] },
      { name: "triple", type: tuple([BOOL, NUM, tuple([STR, BOOL])]), args: "(true, TsLean.JsNum.int 1, (TsLean.JsString.ofString \"y\", false))", node: [true, 1, ["y", false]] },
      { name: "single", type: tuple([NUM]), args: "(TsLean.JsNum.int 2)", node: [2] },
      { name: "empty", type: tuple([]), args: "()", node: [] },
    ] as const
    const mod = moduleOf("t.ts", {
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
    const guards = shapes.map((sh) => {
      const json = JSON.stringify(toJson(codec.encodeUntyped(sh.node)))
      return `#guard (match (${sh.name} ${sh.args}).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`
    })
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translation.modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
