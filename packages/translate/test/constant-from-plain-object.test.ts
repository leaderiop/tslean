import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { OBJECT_PROTOTYPE_KEYS, WORK_BUDGET, reference } from "../src/model-run.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-209: a module constant that reads a string-keyed plain object. The object is `TsLean.JsMap.fromEntries`, whose key order is
 * a structural sort, so the proof of the constant evaluates it. A constant the reference run cannot give a value, and that is
 * emitted all the same because it is a pure term, refuses its readers. Every constant is Node's value (this process imports the
 * fixture), through the real compiler. */

const DIR = "packages/translate/test/fixtures/constant-from-plain-object"
const file = (name: string): string => `${DIR}/${name}.ts`

async function extracted(config: string): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await recorded(`${DIR}/${config}`)
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  return program.modules
}

const load = async (name: string): Promise<Record<string, unknown>> => (await import(pathToFileURL(join(REPO, file(name))).href)) as Record<string, unknown>
const text = (mod: TsirModule, guards: readonly string[] = []): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** Every constant of the fixture is emitted and is Node's value. */
async function agrees(name: string, config: string, probe: string): Promise<readonly string[]> {
  const mod = (await extracted(config)).find((m) => m.path === file(name))!
  const { declarations } = translate([mod])
  expect([...declarations.values()].filter((o) => o.status !== "emitted")).toEqual([])
  const exports = await load(name)
  const guards = mod.constants.map((c) => `-- ${c.name}\n#guard ${c.name} == ${leanTerm(exports[c.name], c.type, mod)}`)
  const outcome = await lean(text(mod, guards), { name: probe })
  expect(outcome.output).not.toContain("error")
  expect(outcome.status).toBe(0)
  return mod.constants.map((c) => c.name)
}

describe("a constant that reads a string-keyed plain object (T-P6-209)", () => {
  it("is Node's value in Lean: an own key, an absent key, a function that reads, a receiver with nils, the key order", { timeout: 600000 }, async () => {
    const exports = await load("input")
    // The headline facts are Node's.
    expect(["own", "absent", "called", "calledAbsent", "chainedNil", "shadowed"].map((name) => exports[name])).toEqual([2, undefined, 2, undefined, 2, 5])
    expect(exports.orderedKeys).toEqual(["0", "2", "10", "4294967294", "b", "a", "01", "4294967295", "-1"])
    // An ES `Map` counts its entries, a plain object owns the key.
    expect(["sizeOwn", "sizeOwnIsCount", "sizeNext", "sizeCalled", "sizeIndex", "sizeOfSet"].map((name) => exports[name])).toEqual([2, 1, 2, 2, 8, 3])
    expect(["objectSize", "objectSizeCalled", "objectSizeAbsent"].map((name) => exports[name])).toEqual([5, 5, undefined])
    expect(await agrees("input", "tsconfig.json", "ConstantFromPlainObject")).toHaveLength(Object.values(exports).filter((v) => typeof v !== "function").length)
  })

  it("is Node's value with `noUncheckedIndexedAccess` off", { timeout: 600000 }, async () => {
    await agrees("unchecked", "tsconfig.unchecked.json", "ConstantFromPlainObjectUnchecked")
  })

  it("control: a guard with another value is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = (await extracted("tsconfig.json")).find((m) => m.path === file("input"))!
    const outcome = await lean(text(mod, ["#guard own == none"]), { name: "ConstantFromPlainObjectControl" })
    expectRejected(outcome, FALSE_GUARD)
  })

  it("with no value Lean computes is refused at the constant, a reader of a pure constant with none too; a reader of a refused one is TSL-E507", { timeout: 600000 }, async () => {
    const modules = await extracted("tsconfig.refused.json")
    const refused = (mods: readonly TsirModule[]): unknown => {
      const { declarations } = translate(mods)
      return Object.fromEntries([...declarations.values()].flatMap((o) => (o.status === "refused" ? [[o.id.replace(/^.*#/, ""), `${o.code}: ${o.detail}`]] : [])))
    }
    const model = "has an initialiser that leaves the verified model when the module loads: "
    const unsupported = " leaves the verified model: an operation the model does not support"
    const erased = " leaves the verified model: a non-integral number, with which the model does not compute (at "
    const reads = (name: string): string => `TSL-E502: has an initialiser that reads \`${name}\`, which is not proven to have a value Lean computes: `
    // Each of these runs reads a long text or builds a wide object, and takes more than the budget that this test sets.
    const long = "Lean's kernel would take longer to evaluate it than the translator allows for one constant. This says nothing against its value"
    const dear = `TSL-E502: has an initialiser that is too dear to check: ${long}; write the value, or compute it in a function`
    const expected = {
      inherited: `TSL-E502: ${model}reading \`toString\`, which the object does not own and \`Object.prototype\` defines, at 8:26${unsupported}`,
      inheritedCalled: `TSL-E502: ${model}reading \`__proto__\`, which the object does not own and \`Object.prototype\` defines, at 5:72${unsupported}`,
      wide: dear,
      wideRead: "TSL-E507: uses wide, which the translator refused (TSL-E502)",
      wideReader: "TSL-E507: uses wideRead, which the translator refused (TSL-E502)",
      longRead: dear,
      longPairsLength: `${reads("longPairs")}${long}`,
      sortedLength: `${reads("sorted")}${long}`,
      againLength: `${reads("sorted")}${long}`,
      readerOfReader: "TSL-E507: uses sortedLength, which the translator refused (TSL-E502)",
      sortedCount: `${reads("sorted")}${long}`,
      // Its module comes before the one of `sortedCount`.
      readerElsewhere: `TSL-E507: uses sortedCount of ${file("sorted")}, which the translator refused (TSL-E502)`,
      // Reads a constant with no proven value and a refused one.
      both: "TSL-E507: uses outside, which the translator refused (TSL-E502)",
      outside: expect.stringContaining("TSL-E502: has an initialiser that leaves the verified model"),
      pair: "TSL-E507: uses outside, which the translator refused (TSL-E502)",
      pairLength: "TSL-E507: uses pair, which the translator refused (TSL-E507)",
      sizeIsEntry: `TSL-E502: ${model}\`<a non-integral number> + <a non-integral number>\`${erased}37:47)`,
      sizeIndexOut: `TSL-E502: ${model}the assumed cast at 35:93 (\`a:nonNull.1\`) is violated: the value is absent${unsupported}`,
      sizeOfLongKeys: dear,
      sizeOfLongMembers: dear,
      longTextLength: `${reads("longText")}${long}`,
    }
    reference.workBudget = 14_000
    try {
      expect(refused(modules)).toEqual(expected)
      // The refusals do not depend on the order of the modules.
      expect(refused([...modules].reverse())).toEqual(expected)
    } finally {
      reference.workBudget = WORK_BUDGET
    }
    // At the real budget the objects are emitted, and a read that goes through all their keys is not.
    const real = refused(modules) as Record<string, string>
    expect([real.wide, real.wideRead, real.longPairs, real.longRead, real.longTextLength]).toEqual([undefined, dear, undefined, dear, undefined])
  })

  it("a key the object inherits is rejected by Lean when its read is emitted unchecked", { timeout: 600000 }, async () => {
    const modules = await extracted("tsconfig.refused.json")
    const mod = modules.find((m) => m.path === file("refused"))!
    const kept = ["A", "inherited"]
    reference.enabled = false
    try {
      const outcome = await lean(text({ ...mod, functions: [], constants: mod.constants.filter((c) => kept.includes(c.name)) }), { name: "ConstantInheritedKeyUnchecked" })
      expect(outcome.output.match(/error: /g)).toHaveLength(1)
      expect(outcome.output).toContain("Tactic `decide` proved that the proposition")
    } finally {
      reference.enabled = true
    }
  })

  it("the inherited names are those of the running Node's `Object.prototype`", () => {
    expect([...OBJECT_PROTOTYPE_KEYS].sort()).toEqual(Object.getOwnPropertyNames(Object.prototype).sort())
  })
})
