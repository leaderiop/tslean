import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { asked } from "./fixtures/kept-functions/asked/input.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-440 (EL-COMP-007 §10): why a function that `push` keeps must count as called from anywhere. The front refuses `asked/`. `owned/` is
 * the same program with `Object.hasOwn` for the `in`, which it admits; with the `in` put back it is what the front gave of `asked/` before,
 * and Lean proves of its translation that no call answers `false`. Node answers `false` to each. */
const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/kept-functions"
const HAS_OWN = { form: "Object.hasOwn:unknown", model: "lib:es/ObjectConstructor#hasOwn" }
const IN = { form: "Reflect.has:unknown", model: "lib:es/Reflect#has" }

describe("a function that `push` keeps, and the object without a prototype it makes (T-P6-440)", () => {
  let before!: TsirModule
  beforeAll(async () => {
    const { program } = await recorded(`${DIR}/owned/tsconfig.json`)
    const found = program.modules.find((m) => m.path === `${DIR}/owned/input.ts`)!
    let put = 0
    before = JSON.parse(JSON.stringify(found), (_, part: { readonly form?: string; readonly model?: string } | null) => {
      if (part?.form !== HAS_OWN.form || part.model !== HAS_OWN.model) return part
      put += 1
      return { ...part, ...IN }
    }) as TsirModule
    expect(put).toBe(1)
  })

  it("is refused, and the program without the `in` is not", async () => {
    const { outcomes } = await recorded(`${DIR}/asked/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.endsWith("#asked")).map((o) => [o.status, o.codes])).toEqual([["refused", ["TSL-E214"]]])
    expect(before.functions.map((f) => f.name)).toEqual(["asked"])
  })

  it("Node answers `false`", () => {
    expect([asked([1]), asked([])]).toEqual([false, false])
  })

  it("Lean proves that the program as it was never answers `false`", { timeout: 900_000 }, async () => {
    const text = moduleText(before).join("\n")
    const [groupBy] = /ext_es_ObjectConstructor_groupBy_\w+/.exec(text)!
    const outcome = await lean(
      `${HEADER([before])}
namespace TsLeanCorpus.External
opaque ${groupBy} {ε : Type} (xs : List JsNum) (key : Unit → JsResult ε JsString) : JsResult ε (JsMap (Option (List JsNum)))
end TsLeanCorpus.External
${text}
open ${namespacePrefix(before.path, DEFAULT_LEAN_ROOT)}
theorem hasText (fields) : Unknown.hasProperty (.obj fields) (JsString.ofUtf16 "toString") = some true := by
  have : (Unknown.objectPrototypeKeys.any fun s => decide (JsString.ofString s = JsString.ofUtf16 "toString")) = true := by decide
  simp only [Unknown.hasProperty, this, Bool.or_true]
theorem isObject (fields) : ((Unknown.typeOf (.obj fields) == JsString.ofUtf16 "object") && !(Unknown.isNull (.obj fields))) = true := rfl
theorem bind_ne {α} (m : JsResult TslValue α) (k : α → JsResult TslValue Bool) (hk : ∀ a, k a ≠ pure false) : (m >>= k) ≠ pure false := by
  intro h
  rcases m with _ | (e | a)
  · cases h
  · cases h
  · exact hk a h
theorem never_false (xs : List JsNum) : asked xs ≠ pure false := by
  unfold asked
  apply bind_ne; intro r
  apply bind_ne; intro g
  simp only [hasText, isObject, ite_true]
  intro h; cases h
#print axioms never_false
`,
      { name: "KeptFunctions" },
    )
    expect(outcome.output).not.toContain("error")
    expect(outcome.output).toContain("'never_false' depends on axioms: [propext]")
    expect(outcome.status).toBe(0)
  })
})
