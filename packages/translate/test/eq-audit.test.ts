import { readdirSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

/** T-P0-35 audit: every strict-equality (`eq`) node of the committed corpus has
 * operands whose Lean `==` agrees with JavaScript `===`.
 *
 * The rule, per operand type (after `undefined`/`null` sides, which lower to
 * `isNone`): `string`, `boolean`, `bigint`, non-number literals, string enums
 * and options of those have a reflexive structural `==` that equals `===`. A
 * `number` payload (also inside an `option`, also a number literal) does not
 * (`NaN !== NaN`; two erased `frac` values), so it is never allowed to reach a
 * plain `==`: two plain numbers are the front-end's `num` relation, an optional
 * number goes through `JsNum.strictEq` in the translator (T-P0-35). Everything
 * else (records, arrays, unions) is refused earlier as TSL-E303.
 *
 * Audited paths (each recorded in the T-P0-35 handoff): `===`/`!==` (this
 * test), `switch` labels (built as `eq` nodes by the translator, covered by the
 * option-eq guards), `includes`/`indexOf` rows (number elements only, with
 * `sameValueZeroNumM`/`strictNumM`, fallible on two erased `frac` values since
 * T-P1-21; other element types are the opaque external), `Map`/`Set` keys
 * (`JsKey`; a `Set` of numbers is built by the fallible `ofValuesM`, T-P1-21;
 * object keys are out of scope: TSL-E304). */
const GOLDEN = resolve(import.meta.dirname, "../../../fixtures/golden/tsir")

type Type = { k: string; some?: Type; value?: unknown; decl?: string }
interface EqNode { k: "eq"; l: { type: Type }; r: { type: Type } }

const modules = readdirSync(GOLDEN)
  .filter((f) => f.endsWith(".tsir.json"))
  .map((f) => JSON.parse(readFileSync(resolve(GOLDEN, f), "utf8")) as { path: string; types?: { id: string; k: string }[] })

const eqNodes = (module: unknown): EqNode[] => {
  const found: EqNode[] = []
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== "object") return
    if (Array.isArray(v)) return v.forEach(walk)
    const node = v as Record<string, unknown>
    if (node["k"] === "eq") found.push(node as unknown as EqNode)
    for (const key of Object.keys(node)) walk(node[key])
  }
  walk(module)
  return found
}

describe("strict equality in the corpus: Lean `==` agrees with `===` (T-P0-35)", () => {
  it("has strict-equality nodes to audit", () => {
    expect(modules.flatMap(eqNodes).length).toBeGreaterThan(50)
  })

  for (const module of modules) {
    it(`${module.path}: no eq node compares numbers structurally`, () => {
      const decls = new Map((module.types ?? []).map((t) => [t.id, t.k]))
      const reflexive = (type: Type): boolean => {
        switch (type.k) {
          case "str":
          case "bool":
          case "bigint":
            return true
          case "lit":
            return typeof type.value !== "number"
          case "ref":
            return decls.get(type.decl ?? "") === "enum"
          case "option":
            return type.some !== undefined && reflexive(type.some)
          default:
            return false
        }
      }
      const nil = (type: Type): boolean => type.k === "undef" || type.k === "null"
      for (const node of eqNodes(module)) {
        const ok = nil(node.l.type) || nil(node.r.type) || (reflexive(node.l.type) && reflexive(node.r.type))
        expect(ok, JSON.stringify([node.l.type, node.r.type])).toBe(true)
      }
    })
  }
})
