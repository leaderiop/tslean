import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { translate, DEFAULT_LEAN_ROOT } from "@ts-lean/translate"
import { readTsirGoldens } from "../src/corpus.ts"
import { EFFECT_NOT_WIRED, corpusFunctions } from "../src/pipeline/drt-corpus.ts"

/* T-P5-14: the oracle answers an Effect function's RUN under a services script (EL-COMP-009 §7.6), a request the DRT
 * gate's plain call path does not make; until T-P5-11 wires `TsRunner.runEffect` into the gate, the corpus the gate
 * sees lists every answered Effect entry as not run, with that reason, and leaves every other entry as it was. */

const REPO = resolve(import.meta.dirname, "../../..")

describe("the DRT corpus keeps an answered Effect entry out of the gate until T-P5-11", () => {
  const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
  const table = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle
  const { functions } = corpusFunctions(modules, join(REPO, "fixtures"))
  const byKey = new Map(functions.map((f) => [f.key, f]))

  it("an answered Effect entry is refused with the T-P5-11 reason; a refused one keeps its own reason; every other entry is unchanged", () => {
    const answered = table.filter((e) => e.effect !== undefined && e.refused === null)
    expect(answered.map((e) => e.key)).toContain("v:apps/service-port.ts#activate")
    for (const e of answered) expect(byKey.get(e.key)?.refused, e.key).toBe(EFFECT_NOT_WIRED)
    for (const e of table.filter((x) => x.effect === undefined || x.refused !== null)) expect(byKey.get(e.key)?.refused, e.key).toBe(e.refused)
    // T-P5-18: an Effect `Option`/`Result` channel is answered by the oracle, so those rows wait for T-P5-11 too.
    expect(byKey.get("v:apps/workflow-effect-rows.ts#optionRow")?.refused).toBe(EFFECT_NOT_WIRED)
    expect(byKey.get("v:apps/workflow-effect-rows.ts#resultRow")?.refused).toBe(EFFECT_NOT_WIRED)
    expect(byKey.get("v:apps/predicate-tree.ts#evalTree")?.refused).toBeNull()
  })
})
