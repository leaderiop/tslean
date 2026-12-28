import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm, stringTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-153: the values of a `Set` spread were appended at the set's own element type, so `[...s, null]` was a `List JsNum`
 * beside a `List (Option JsNum)`, which Lean rejects. They are converted to the elements of the literal, as an array's are. */

const DIR = "packages/translate/test/fixtures/set-spread-beside-a-nil"
const REL = `${DIR}/input.ts`

const extracted = recorded(`${DIR}/tsconfig.json`)
const moduleAt = async (path: string): Promise<TsirModule> => (await extracted).program.modules.find((m) => m.path === path) as TsirModule

const LISTED = [
  "nullLast", "nullFirst", "undefLast", "undefFirst", "bothLast", "bothFirst", "around", "strings", "flags", "parameter", "aliased", "literals", "digits", "inline",
  "declaredNull", "declaredUndef", "declaredBoth", "declaredAlone", "argument", "returned",
  "unknownNull", "unknownNullFirst", "unknownUndef", "unknownUndefLast", "unknownBoth", "unknownBothFirst", "unknownList", "mixed", "same", "besideArray", "setItems",
]

describe("a `Set` spread in an array literal of wider elements (T-P6-153)", () => {
  it("every declaration of the fixture is extracted and translated", async () => {
    const { outcomes } = await extracted
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    const mod = await moduleAt(REL)
    expect([...translate([mod]).declarations].filter(([, o]) => o.status === "refused")).toEqual([])
    expect(mod.functions.map((fn) => fn.name)).toEqual(expect.arrayContaining(LISTED))
  })

  it("each one holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await moduleAt(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const listed = (name: string): string => (node[name] as () => string)()
    expect(["bothLast", "unknownBoth"].map(listed)).toEqual(["n3,n1,n2,null,undefined,", "sb,sa,null,undefined,"])
    const guards = LISTED.map((name) => `#guard decide (((${name} : TsLean.JsResult _root_.Empty TsLean.JsString)).run.bind _root_.Except.toOption = some ${stringTerm(listed(name))})`)
    expect(node["CONST"]).toEqual([4, 5, null])
    guards.push(`#guard decide (CONST = TsLean.List.ofArray [some (TsLean.JsNum.int 4), some (TsLean.JsNum.int 5), none])`, `#guard decide (CONST_LENGTH = ${numberTerm(node["CONST_LENGTH"])})`)
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`
    const outcome = await lean(text, { name: "SetSpreadBesideANil" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a pair with no conversion is a located refusal", async () => {
    const mod = structuredClone(await moduleAt(REL))
    const widen = (node: unknown): void => {
      if (node === null || typeof node !== "object") return
      const type = (node as { type?: { k?: string; elem?: unknown } }).type
      if ((node as { k?: string }).k === "array" && type?.k === "array") type.elem = { k: "bigint" }
      for (const value of Object.values(node)) widen(value)
    }
    widen(mod.functions.find((fn) => fn.name === "declaredAlone"))
    const refused = [...translate([mod]).declarations].flatMap(([id, o]) => (o.status === "refused" ? [[id.split("#")[1], o.code, o.detail]] : []))
    expect(refused).toEqual([["declaredAlone", "TSL-E512", "element at body[0].init.items[0]: num[] → bigint[] has no conversion"]])
  })
})
