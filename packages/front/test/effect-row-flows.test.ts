import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"

/** T-P6-342: what a row of `Effect` is given, and what it hands to a function, is judged as at any other place where a value lands: refused
 * where the value may have a key that its type does not name and the wider type does. What Node and Lean give for each function is in
 * `packages/translate/test/effect-row-flows.test.ts`, which reads the same programs. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/translate/test/fixtures/effect-row-flows"

describe("a further key of what a row of Effect hands over (T-P6-342)", () => {
  it("is refused where it may be there, and only there", { timeout: 120000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const functionsOf = (file: string): readonly string[] => program.modules.find((m) => m.path === `${DIR}/${file}`)!.functions.filter((f) => f.exported).map((f) => `v:${DIR}/${file}#${f.name}`)
    const refused = outcomes.filter((o) => o.status === "refused")
    expect(refused.filter((o) => /\/(input|classes)\.ts#/.test(o.decl))).toEqual([])
    expect([functionsOf("input.ts").length, functionsOf("classes.ts").length]).toEqual([33, 3])
    const inRefused = refused.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#`))
    expect(inRefused.length).toBe(51)
    expect(inRefused.filter((o) => o.codes.join() !== "TSL-E305")).toEqual([])
    expect(refused.filter((o) => o.decl.startsWith(`v:${DIR}/keys.ts#`)).map((o) => [o.decl.split("#")[1], o.codes])).toEqual([["keysOfLocal", ["TSL-E305"]], ["keysOfResult", ["TSL-E305"]]])
  })
})
