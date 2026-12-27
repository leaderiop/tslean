import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import type { ParsedFeature } from "@effect-cucumber/gherkin"
import { loadFeature } from "@effect-cucumber/vitest"
import { describe, expect, it } from "vitest"
import { partOf } from "../features/step-definitions/PartOfFeature.ts"

/** A feature may have several runner files (T-P6-418): each of its scenarios runs in exactly one of them. */
const FOLDER = path.join(import.meta.dirname, "../features")

/** The feature of a runner and the ids it chooses, `null` for all. A runner in another form is refused, as it could leave scenarios out unseen. */
function runnerOf(text: string): { readonly feature: string; readonly ids: readonly string[] | null } {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "")
  const features = [...code.matchAll(/await loadFeature\(fileURLToPath\(new URL\("\.\/([\w-]+\.feature)", import\.meta\.url\)\)\)/g)]
  const starts = [...code.matchAll(/^describeFeature\((?:feature|partOf\(feature, (\["S\d+"(?:, "S\d+")*\])\)), WorldLive, \(\{ use \}\) => \{$[\s\S]*?^\}\)$/gm)]
  if (features.length !== 1 || starts.length !== 1 || code.split("describeFeature(").length !== 2 || code.split("loadFeature(").length !== 2) throw new Error("not one feature that is run whole or by partOf(feature, [\"S1\", …])")
  return { feature: features[0]![1]!, ids: starts[0]![1] === undefined ? null : (JSON.parse(starts[0]![1]) as string[]) }
}

/** What is wrong with the runners of one feature: a scenario that none runs, or that several run. */
function wrong(feature: ParsedFeature, runners: ReadonlyMap<string, readonly string[] | null>): string[] {
  const parts = [...runners].map(([file, ids]) => [file, new Set((ids === null ? feature : partOf(feature, ids)).allScenarios.map(({ id }) => id))] as const)
  return feature.allScenarios.flatMap(({ id, name }) => {
    const by = parts.filter(([, ran]) => ran.has(id)).map(([file]) => file)
    return by.length === 1 ? [] : [`${name}: ${by.length === 0 ? "no runner file" : by.join(", ")}`]
  })
}

const load = (name: string) => loadFeature(path.join(FOLDER, name))

it("each scenario of a feature that has a runner runs in exactly one file", async () => {
  const runners = new Map<string, Map<string, readonly string[] | null>>()
  for (const file of readdirSync(FOLDER).filter((name) => name.endsWith(".steps.test.ts"))) {
    const { feature, ids } = runnerOf(readFileSync(path.join(FOLDER, file), "utf8"))
    runners.set(feature, (runners.get(feature) ?? new Map<string, readonly string[] | null>()).set(file, ids))
  }
  expect(runners.get("ts_lean_verify.feature")!.size).toBeGreaterThan(1)
  for (const [feature, files] of runners) expect(wrong(await load(feature), files), feature).toEqual([])
})

describe("the guard", () => {
  it("names a scenario that no file runs, also a new one, and one that two files run", async () => {
    const feature = await load("ts_lean_drt.feature")
    const names = feature.allScenarios.map(({ name }) => name)
    const all = new Map([["a", ["S62", "S63"]], ["b", ["S64", "S65"]]])
    expect(wrong(feature, all)).toEqual([])
    expect(wrong(feature, new Map([["a", null]]))).toEqual([])
    expect(wrong(feature, new Map([["a", ["S62", "S63"]], ["b", ["S65"]]]))).toEqual([`${names[2]}: no runner file`])
    expect(wrong(feature, new Map([["a", ["S62", "S63", "S64"]], ["b", ["S64", "S65"]]]))).toEqual([`${names[2]}: a, b`])
    expect(wrong(feature, new Map<string, readonly string[] | null>([["a", null], ["b", ["S65"]]]))).toEqual([`${names[3]}: a, b`])
    const [first] = feature.allScenarios
    const more = (tags: readonly string[]) => ({ ...feature, allScenarios: [...feature.allScenarios, { ...first!, id: "new", name: "a new one", tags }] })
    expect(wrong(more(["@BDD-S99"]), all)).toEqual(["a new one: no runner file"])
    expect(wrong(more([]), all), "without an id").toEqual(["a new one: no runner file"])
    expect(() => wrong(more(["@BDD-S62"]), all), "an id twice").toThrow("2 scenarios of")
    expect(() => partOf(feature, ["S41"])).toThrow("0 scenarios of")
  })

  it("a part keeps the rules of its scenarios and no empty one", async () => {
    const part = partOf(await load("ts_lean_verify.feature"), ["S42", "S61"])
    expect(part.rules.map(({ scenarios }) => scenarios.length)).toEqual([1, 1])
    expect(part.rules.flatMap(({ scenarios }) => scenarios)).toEqual(part.allScenarios)
  })

  it("refuses a runner that it cannot read", () => {
    const text = readFileSync(path.join(FOLDER, "ts_lean_verify_s43.steps.test.ts"), "utf8")
    expect(runnerOf(text)).toEqual({ feature: "ts_lean_verify.feature", ids: ["S43"] })
    for (const [from, to] of [
      ['partOf(feature, ["S43"])', "partOf(feature, IDS)"],
      ['partOf(feature, ["S43"])', "{ ...feature, allScenarios: [] }"],
      ["\n})\n", '\n}, { includeTags: ["@BDD-S43"] })\n'],
      ["describeFeature(partOf", "describeFeature.skip(partOf"],
      ["ts_lean_verify.feature", "../other.feature"],
    ] as const) {
      expect(text, from).toContain(from)
      expect(() => runnerOf(text.replaceAll(from, to)), to).toThrow("not one feature")
    }
  })
})
