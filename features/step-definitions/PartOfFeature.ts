/**
 * A part of a feature, for a feature whose scenarios are spread over runner files that run side by side (T-P6-418).
 * tests/feature-runners.test.ts holds that each scenario is in exactly one of them. The tag filters of `describeFeature` do not do it:
 * they leave the `Rule:` blocks without a scenario, and vitest calls a block without a test red.
 */
import type { ParsedFeature } from "@effect-cucumber/gherkin"

type Scenario = ParsedFeature["allScenarios"][number]

/** `feature` with only the scenarios tagged `@BDD-<id>`; each id has to name exactly one. */
export function partOf(feature: ParsedFeature, ids: ReadonlyArray<string>): ParsedFeature {
  for (const id of ids) {
    const count = feature.allScenarios.filter((each) => each.tags.includes(`@BDD-${id}`)).length
    if (count !== 1) throw new Error(`${count} scenarios of ${feature.uri} are tagged @BDD-${id}`)
  }
  const chosen = (scenarios: ReadonlyArray<Scenario>) => scenarios.filter((each) => ids.some((id) => each.tags.includes(`@BDD-${id}`)))
  return {
    ...feature,
    scenarios: chosen(feature.scenarios),
    rules: feature.rules.map((rule) => ({ ...rule, scenarios: chosen(rule.scenarios) })).filter((rule) => rule.scenarios.length > 0),
    allScenarios: chosen(feature.allScenarios),
  }
}
