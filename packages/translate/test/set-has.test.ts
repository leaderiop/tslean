import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-22: `Set.prototype.has` (also on `ReadonlySet`) is a `libCall` onto
 * `TsLean.JsSet.has` (`hasM` over numbers: two `frac` keys cannot be told
 * apart), the argument wrapped in the key the element type names. An element
 * type without a key row (an object) keeps the opaque external. The expected
 * values are what Node prints for the same fixture. */

const REL = "packages/translate/test/fixtures/set-has/input.ts"

const S = `def s (x : String) : JsString := JsString.ofUtf16 x
def n (k : Int) : JsNum := JsNum.int k
def strs (xs : List String) : JsSet := JsSet.ofValues (xs.map fun x => JsKey.str (s x))
def nums (xs : List JsNum) : JsSet := JsSet.ofValues (xs.map JsKey.num)
def bools (xs : List Bool) : JsSet := JsSet.ofValues (xs.map JsKey.bool)`

const GUARDS = `
#guard (hasStr (ε := Empty) (strs ["a", "b"]) (s "a")).run = some (.ok true)
#guard (hasStr (ε := Empty) (strs ["a", "b"]) (s "c")).run = some (.ok false)
#guard (hasStr (ε := Empty) (strs []) (s "")).run = some (.ok false)
#guard (hasStr (ε := Empty) (strs [""]) (s "")).run = some (.ok true)
-- Numbers: SameValueZero (NaN is found, -0 is 0), and the fallible form.
#guard (hasNum (ε := Empty) (nums [n 1, n 2]) (n 2)).run = some (.ok true)
#guard (hasNum (ε := Empty) (nums [n 1, n 2]) (n 3)).run = some (.ok false)
#guard (hasNum (ε := Empty) (nums [.nan]) .nan).run = some (.ok true)
#guard (hasNum (ε := Empty) (nums [n 1]) .nan).run = some (.ok false)
#guard (hasNum (ε := Empty) (nums [.posInf]) .posInf).run = some (.ok true)
-- Two fractional keys cannot be told apart in the model: the call fails instead of answering.
#guard (hasNum (ε := Empty) (nums [(.frac .oneHalf)]) (.frac .oneHalf)).run = some (.error (.model .nonIntegral))
#guard (hasBool (ε := Empty) (bools [true]) true).run = some (.ok true)
#guard (hasBool (ε := Empty) (bools [true]) false).run = some (.ok false)
#guard (hasBool (ε := Empty) (bools []) false).run = some (.ok false)
#guard (builtStr (ε := Empty) [s "x", s "y", s "x"] (s "y")).run = some (.ok true)
#guard (builtStr (ε := Empty) [] (s "y")).run = some (.ok false)
#guard (builtNum (ε := Empty) [n 1, n 2] (n 1)).run = some (.ok true)
#guard (builtNum (ε := Empty) [n 1, n 2] (n 5)).run = some (.ok false)
`

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { decl: string; status: string }[] }> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/set-has/tsconfig.json")
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

/** The module without `hasRole`, whose opaque external belongs to no corpus `External.lean`. */
const withoutOpaque = (mod: TsirModule): TsirModule => ({ ...mod, functions: mod.functions.filter((f) => f.name !== "hasRole"), externals: [] })

/** Every node of `value` whose `k` is `libCall` or `extCall`, depth first. */
function calls(value: unknown): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== "object") return
    if (Array.isArray(v)) return v.forEach(walk)
    const node = v as Record<string, unknown>
    if (node["k"] === "libCall" && typeof node["model"] === "string") found.push(node["model"])
    if (node["k"] === "extCall" && typeof node["ext"] === "string") found.push(node["ext"])
    for (const key of Object.keys(node)) walk(node[key])
  }
  walk(value)
  return found
}

describe("Set.prototype.has is a library row (T-P2-22)", () => {
  it("lowers to a libCall for string, number and boolean elements, and keeps the external for objects", async () => {
    const { mod, outcomes } = await fixture()
    const of = (name: string) => calls(mod.functions.find((f) => f.name === name)?.body)
    for (const name of ["hasStr", "hasNum", "hasBool"]) expect(of(name)).toEqual(["lib:es/ReadonlySet#prototype.has"])
    for (const name of ["builtStr", "builtNum"]) expect(of(name).sort()).toEqual(["lib:es/Set#constructor", "lib:es/Set#prototype.has"])
    // A Set of records compares its elements by reference: R-Identity's
    // collection half (TSL-E304) refuses it since T-P3-08 wired the rule
    // (until then it stayed the opaque external, CCR-EL-146).
    expect(of("hasRole")).toEqual([])
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([
      { decl: `v:${REL}#hasRole`, status: "refused", codes: ["TSL-E304"], span: expect.anything() },
    ])
  })

  it("emits the pure row for strings and booleans, the fallible one for numbers, over the key the element names", async () => {
    const { mod: full } = await fixture()
    const mod = withoutOpaque(full)
    const body = moduleText(mod).join("\n")
    expect(body).toContain("TsLean.JsSet.has s (TsLean.JsKey.str k)")
    expect(body).toContain("TsLean.JsSet.has s (TsLean.JsKey.bool k)")
    expect(body).toMatch(/← TsLean\.JsSet\.hasM s \(TsLean\.JsKey\.num k\)/)
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 400000 }, async () => {
    const { mod: full } = await fixture()
    const mod = withoutOpaque(full)
    const text = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${GUARDS}`
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node fails (the probe checks values)", { timeout: 400000 }, async () => {
    const { mod: full } = await fixture()
    const mod = withoutOpaque(full)
    const wrong = `#guard (hasNum (ε := Empty) (nums [.nan]) .nan).run = some (.ok false)\n`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${S}\n${wrong}`)
    expectRejected(result, FALSE_GUARD)
  })
})
