import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { errorTypeName, throwingFunctions } from "../src/funs.ts"
import { namespacePrefix } from "../src/layout.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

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
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const decls = new Map(mod.types.map((d) => [d.id as string, d]))
  const throwers = throwingFunctions(mod)
  return { mod, generic: new Set(mod.functions.filter((f) => errorTypeName(f, decls, throwers) === null).map((f) => f.name)) }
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
    expect(thrown).toBe(5)
    // `variantThrower` throws the union's constructor: its declared carrier.
    const variant = `-- variantThrower(3) — Node throws { _tag: "A", n: 3 }\n#guard (match (variantThrower (TsLean.JsNum.int 3)).run with | some (.error (.thrown (.A r))) => decide (r.n = TsLean.JsNum.int 3) | _ => false)\n#guard (match (variantThrower (TsLean.JsNum.int 0)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 0) | _ => false)`
    expect(() => exports.variantThrower!(3)).toThrow()
    expect(exports.variantThrower!(0)).toBe(0)
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n${variant}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toContain("throwJs (TsLean.Oracle.encNum (TsLean.JsNum.int 7))")
  })

  it("a thrown value with no encoding in the library is refused TSL-E509, never emitted ill-typed", async () => {
    const { mod } = await fixture()
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("-- TSL-E509: function nullThrower: a thrown `null` value has no exact `tsl-value/0` encoding")
    expect(emitted).toContain("-- TSL-E509: function recordListThrower: a thrown `array` value has no exact `tsl-value/0` encoding")
    expect(emitted).not.toMatch(/def nullThrower|def recordListThrower/)
  })
})
