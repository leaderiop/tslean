import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { FACADE } from "../src/facade.ts"
import { jsStringTerm } from "../src/print.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const codec = valueCodec(typeTable([]))

/** T-P6-17: `new Error(m)` and the six NativeErrors build the error record `{ name, message }` (`TsLean.JsError`,
 * `lean/TsLean/Value.lean`), carried as its `tsl-value/0` view under the opaque error carrier. Real Lean against FRESH
 * Node runs: a returned value is compared with Node's; a thrown one with the `name` and `message` Node's `catch (e)`
 * reads off the JavaScript error (`e.name`, `e.message`), as the record `{ name, message }`. */

const DIR = "packages/translate/test/fixtures/error-constructors"
const REL = `${DIR}/input.ts`

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const term = (v: number | string): string => (typeof v === "number" ? num(v) : jsStringTerm(v))

interface Row {
  readonly fn: string
  readonly args: readonly (number | string)[]
}

const ROWS: readonly Row[] = [
  { fn: "parseLevel", args: ["", 9] },
  { fn: "parseLevel", args: ["x", 9] },
  { fn: "parseLevel", args: ["12", 9] },
  { fn: "parseLevel", args: ["7", 9] },
  { fn: "assertOperator", args: ["===="] },
  { fn: "assertOperator", args: ["!="] },
  { fn: "assertOperator", args: [">="] },
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((k): Row => ({ fn: "pick", args: [k] })),
  { fn: "both", args: ["", ">"] },
  { fn: "both", args: ["3", "!"] },
  { fn: "both", args: ["3", "<="] },
  { fn: "recover", args: ["x"] },
  { fn: "recover", args: ["4"] },
]

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const generic = new Set(
    mod.functions
      .filter((f) => {
        const o = translation.declarations.get(f.id as string)
        return o?.status === "emitted" && o.errorType === "generic"
      })
      .map((f) => f.name),
  )
  return { mod, generic }
}

describe("the error constructors build the modelled error record (T-P6-17)", () => {
  it("every function translates: a TypeError and an Error are one thrown type, the opaque error carrier", async () => {
    const { mod } = await fixture()
    for (const name of ["parseLevel", "assertOperator", "pick", "both"]) {
      const fn = mod.functions.find((f) => f.name === name)!
      expect(fn.throws, name).toEqual({ k: "opaque", origin: { k: "lib", name: "es/Error" } })
    }
    const translation = translate([mod])
    for (const fn of mod.functions) expect(translation.declarations.get(fn.id as string)?.status, fn.name).toBe("emitted")
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain(`TsLean.JsError.construct ${jsStringTerm("TypeError")}`)
    expect(emitted).toContain(`TsLean.JsError.constructEmpty ${jsStringTerm("ReferenceError")}`)
  })

  it("every thrown error's name and message, and every returned value, agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const guards: string[] = []
    let thrown = 0
    for (const row of ROWS) {
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
      const shown = `${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")})`
      try {
        const value = exports[row.fn]!(...row.args) as number
        guards.push(`-- ${shown}: Node returns ${value}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(value)}) | _ => false)`)
      } catch (error) {
        thrown++
        // What a JavaScript `catch (e)` reads off the error: `e.name` (the constructor's, from its prototype) and `e.message`.
        expect(error).toBeInstanceOf(Error)
        const caught = { name: (error as Error).name, message: (error as Error).message }
        const json = JSON.stringify(toJson(codec.encodeUntyped(caught)))
        guards.push(`-- ${shown}: Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`)
      }
    }
    expect(thrown).toBe(14)
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the facade row names the constructor from the call's model, and refuses a call whose constructor it cannot name", () => {
    const base = { form: "Error.new" as const, receiver: null, receiverType: null, resultType: { k: "opaque", origin: { k: "lib", name: "es/Error" } } as const }
    expect(FACADE["Error.new"].emit({ ...base, model: "lib:es/URIError#constructor", args: ["(m)"], bareArgs: ["m"], argTypes: [{ k: "str" }] })).toEqual({
      fn: "TsLean.JsError.construct",
      monadic: false,
      args: [jsStringTerm("URIError"), "(m)"],
    })
    expect(FACADE["Error.new"].emit({ ...base, model: "lib:es/Error#constructor", args: [], bareArgs: [], argTypes: [] })).toEqual({ fn: "TsLean.JsError.constructEmpty", monadic: false, args: [jsStringTerm("Error")] })
    expect(FACADE["Error.new"].emit({ ...base, args: [], bareArgs: [], argTypes: [] })).toBeInstanceOf(TranslatorRefusal)
    expect(FACADE["Error.new"].emit({ ...base, model: "lib:es/Map#constructor", args: [], bareArgs: [], argTypes: [] })).toBeInstanceOf(TranslatorRefusal)
    expect(FACADE["Error.new"].emit({ ...base, model: "lib:es/AggregateError#constructor", args: [], bareArgs: [], argTypes: [] })).toBeInstanceOf(TranslatorRefusal)
  })
})
