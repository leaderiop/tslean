import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Option, Result } from "effect"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"

/** T-P6-267: `o._tag === "Some"` of an `Option` or a `Result` of `effect` was emitted as a field that the Lean value does not have, so Lean refused
 * the module. The tag is read of the constructor, compared or not. Each function of the fixture runs in Node and in the real Lean. */

const DIR = "packages/translate/test/fixtures/tag-of-an-option-or-a-result"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`
const recorded = recordings(import.meta.url)
const moduleOf = async (path: string): Promise<TsirModule> => (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === path)!

type Argument = readonly [node: unknown, lean: string]
const X = scalarTerm("x")
const OPTIONS: readonly Argument[] = [[Option.some("x"), `(some ${X})`], [Option.none(), "none"]]
const RESULTS: readonly Argument[] = [[Result.succeed("x"), `(TsLean.Lib.Effect.Either.right ${X})`], [Result.fail(3), `(TsLean.Lib.Effect.Either.left ${scalarTerm(3)})`]]
const orAbsent = (values: readonly Argument[], absent: null | undefined = undefined): readonly Argument[] => [...values.map(([node, term]): Argument => [node, `(some ${term})`]), [absent, "none"]]
/** The functions whose argument is not a plain `Option`. */
const OTHERS: Readonly<Record<string, readonly Argument[]>> = {
  success: RESULTS, failure: RESULTS, notSuccess: RESULTS, plainResult: RESULTS, switchedResult: RESULTS,
  maybe: orAbsent(OPTIONS), maybeNot: orAbsent(OPTIONS), maybePlain: orAbsent(OPTIONS), maybeChecked: orAbsent(OPTIONS), maybeNull: orAbsent(OPTIONS, null),
  maybeBoth: [...OPTIONS.map(([node, term]): Argument => [node, `(.val ${term})`]), [undefined, ".undef"], [null, ".null"]],
  maybeResult: orAbsent(RESULTS), optionalField: orAbsent(RESULTS),
  nested: [[Option.some(Option.none()), "(some none)"], ...OPTIONS.slice(1)],
}
const linesOf = (mod: TsirModule, guards: readonly string[]): string => [HEADER([mod]), ...moduleText(mod), ...guards].join("\n") + "\n"
const guard = (mod: TsirModule, fn: string, term: string, value: unknown): string => {
  const emitted = translate([mod]).declarations.get(`v:${INPUT}#${fn}`)!
  if (emitted.status !== "emitted") throw new Error(`${fn} is ${emitted.status}`)
  return `#guard (match (${emitted.lean} (ε := Empty) ${term}).run with | some (.ok v) => v == ${scalarTerm(value as string)} | _ => false) -- ${fn}`
}

describe("the tag of an Option and of a Result of effect (T-P6-267)", () => {
  it("is Node's in the real Lean, compared and read, of each value", { timeout: 900000 }, async () => {
    const mod = await moduleOf(INPUT)
    expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Readonly<Record<string, (value: unknown) => unknown>>
    const functions = mod.functions.map((f) => f.name)
    expect(functions).toHaveLength(31)
    const guards = functions.flatMap((fn) => (OTHERS[fn] ?? OPTIONS).map(([value, term]) => guard(mod, fn, term, node[fn]!(value))))
    // Two functions give one answer to all values; each other tells two of them apart.
    const steady = functions.filter((fn) => new Set((OTHERS[fn] ?? OPTIONS).map(([value]) => node[fn]!(value))).size === 1)
    expect([...steady].sort()).toEqual(["noSuchTag", "twice"])
    const outcome = await lean(linesOf(mod, guards), { name: "TagOfAnOption" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects the tag of the other constructor", { timeout: 900000 }, async () => {
    const mod = await moduleOf(INPUT)
    const wrong = [guard(mod, "plain", OPTIONS[0]![1], "None"), guard(mod, "plain", "none", "Some"), guard(mod, "plainResult", RESULTS[0]![1], "Failure"), guard(mod, "plainResult", RESULTS[1]![1], "Success"), guard(mod, "maybePlain", "none", "None")]
    const outcome = await lean(linesOf(mod, wrong), { name: "TagOfAnOptionControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })

  it("is read through an alias, which a document may have", async () => {
    const mod = await moduleOf(INPUT)
    const id = `t:${INPUT}#Named`
    const fn = mod.functions.find((f) => f.name === "plain")!
    const type = fn.params[0]!.type
    const throughAlias = JSON.parse(JSON.stringify(fn).replaceAll(JSON.stringify(type), JSON.stringify({ k: "ref", decl: id }))) as typeof fn
    expect(throughAlias.params[0]!.type).toEqual({ k: "ref", decl: id })
    const document: TsirModule = { ...mod, types: [...mod.types, { k: "alias", id: id as never, name: "Named", target: type }], functions: [throughAlias] }
    const { files, declarations } = translate([document])
    expect(declarations.get(fn.id)).toMatchObject({ status: "emitted" })
    expect(Object.values(files).join("\n")).toContain("| some _ => (TsLean.JsString.ofUtf16 \"Some\")")
  })

  it("a value without a tag in the model is refused, compared as it is read, and so is the payload", async () => {
    const { declarations, defects } = translate([await moduleOf(REFUSED)])
    const said = Object.fromEntries(["ofText", "ofList", "payload", "payloadOfResult"].map((fn) => [fn, JSON.stringify(declarations.get(`v:${REFUSED}#${fn}`))]))
    expect(said["ofText"]).toMatch(/TSL-E500.*the field `\._tag` has no emission here: the value is a `str`/)
    expect(said["ofList"]).toMatch(/TSL-E500.*the field `\._tag` has no emission here: the value is a `array`/)
    expect(said["payload"]).toMatch(/TSL-E500.*the field `\.value` has no emission here/)
    expect(said["payloadOfResult"]).toMatch(/TSL-E500.*the field `\.success` has no emission here/)
    expect(defects).toEqual([])
  })
})
