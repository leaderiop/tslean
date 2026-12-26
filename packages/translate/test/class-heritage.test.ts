import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { jsStringTerm } from "../src/print.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-06: the translator's half of class heritage. A subclass record and its inherited methods are ordinary records and
 * functions, so every extracted declaration of the front end's fixture is emitted; `new E(m)` of an error class is the
 * native constructor's call, so it builds `TsLean.JsError` with the native base's name. Real Lean against FRESH Node runs:
 * a thrown error class's `name` and `message`, as a JavaScript `catch (e)` reads them, equal the Lean error record's. The
 * DRT half (the runner and the comparator on the same fixture) is packages/cli/test/drt-class-heritage.test.ts. */

const DIR = "packages/front/test/fixtures/class-heritage"
const RECORDS = `${DIR}/records.ts`
const BASE = `${DIR}/base.ts`
const ERRORS = `${DIR}/errors.ts`

const codec = valueCodec(typeTable([]))
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

interface Row {
  readonly fn: string
  readonly args: readonly number[] | readonly [boolean]
}

const ROWS: readonly Row[] = [
  ...[-1, 0, 7, 100, 101].map((k): Row => ({ fn: "lookup", args: [k] })),
  ...[-1, 0, 9, 10].map((d): Row => ({ fn: "checkDigit", args: [d] })),
  { fn: "either", args: [true] },
  { fn: "either", args: [false] },
]

async function modules(): Promise<{ readonly at: (rel: string) => TsirModule; readonly extracted: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const at = (rel: string) => program.modules.find((m) => m.path === rel) as TsirModule
  return { at, extracted: new Set(outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)) }
}

describe("class heritage through the translator (T-P6-06)", () => {
  it("every extracted function of the subclass records, inherited methods included, is emitted with its base module", { timeout: 120000 }, async () => {
    const { at, extracted } = await modules()
    const translation = translate([at(BASE), at(RECORDS)])
    expect(translation.projectRefusals).toEqual([])
    const functions = at(RECORDS).functions
    // T-P6-70: `viaBase` passes a Point3 where a Point is expected; the record of Point narrows it, but `baseX` cannot let
    // the narrowed value out (T-P6-67 refused it at lowering), so it is extracted and emitted again.
    expect(functions.map((f) => f.name)).toEqual(expect.arrayContaining(["Point3.scale", "Point4.norm1", "Point4.scale", "Named.kind", "Named.weight", "sum4", "baseX", "viaBase"]))
    for (const fn of functions) {
      expect(extracted.has(fn.id as string), fn.name).toBe(true)
      expect(translation.declarations.get(fn.id as string)?.status, fn.name).toBe("emitted")
    }
  })

  it("`new E(m)` of an error class builds the error record under its native base's name", { timeout: 120000 }, async () => {
    const { at } = await modules()
    const emitted = moduleText(at(ERRORS)).join("\n")
    expect(emitted).toContain(`TsLean.JsError.construct ${jsStringTerm("RangeError")}`)
    expect(emitted).toContain(`TsLean.JsError.construct ${jsStringTerm("TypeError")}`)
    expect(emitted).toContain(`TsLean.JsError.constructEmpty ${jsStringTerm("Error")}`)
    // No error class reaches the Lean output by its own name: the model does not carry the class's identity.
    for (const cls of ["AppError", "NotFound", "BadInput", "OutOfRange"]) expect(emitted).not.toContain(jsStringTerm(cls))
  })

  it("every thrown error class's name and message, and every returned value, agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { at } = await modules()
    const mod = at(ERRORS)
    const translation = translate([mod])
    const generic = new Set(
      mod.functions
        .filter((f) => {
          const o = translation.declarations.get(f.id as string)
          return o?.status === "emitted" && o.errorType === "generic"
        })
        .map((f) => f.name),
    )
    const exports = (await import(pathToFileURL(join(REPO, ERRORS)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const term = (v: number | boolean): string => (typeof v === "boolean" ? String(v) : num(v))
    const guards: string[] = []
    const classes = new Set<string>()
    for (const row of ROWS) {
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
      const shown = `${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")})`
      try {
        const value = exports[row.fn]!(...row.args) as number
        guards.push(`-- ${shown}: Node returns ${value}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(value)}) | _ => false)`)
      } catch (error) {
        expect(error).toBeInstanceOf(Error)
        classes.add((error as Error).constructor.name)
        const caught = { name: (error as Error).name, message: (error as Error).message }
        const json = JSON.stringify(toJson(codec.encodeUntyped(caught)))
        guards.push(`-- ${shown}: Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`)
      }
    }
    // Node threw instances of every admitted error class, and a plain Error.
    expect([...classes].sort()).toEqual(["AppError", "BadInput", "Error", "NotFound", "OutOfRange"])
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translation.modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
