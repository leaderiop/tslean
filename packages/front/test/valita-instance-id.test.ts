import { describe, expect, it } from "vitest"
import { decodeTsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-28: the declaration of badrap/valita@87b62bb6 that crashed `ts-lean extract` (an uncaught SchemaError on the
 * instance id `v:…#dedup__ref(t:…#EnumArray…Undefined)`), minimised under fixtures/valita-instance-id (MIT, see
 * THIRD_PARTY_NOTICES.md). It must extract to a program that decodes, every outcome located. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/valita-instance-id/tsconfig.json"
const REL = "packages/front/test/fixtures/valita-instance-id/input.ts"

describe("valita dedup instance (T-P6-28)", () => {
  it("extracts to a decodable program with located outcomes and a one-`#` instance id", async () => {
    const { program, outcomes } = await extractProgram(TSCONFIG, { repoRoot: repositoryRoot() })
    expect(() => decodeTsirProgram(program)).not.toThrow()
    const instance = program.modules.flatMap((m) => m.functions).find((f) => f.name.startsWith("dedup__"))
    expect(instance?.id).toBe(`v:${REL}#dedup__ref(t:${REL}%23EnumArrayBigintBooleanNullNumberObjectStringUndefined)`)
    expect(outcomes.map((o) => o.decl)).toContain(`v:${REL}#expectedTypesOf`)
    for (const outcome of outcomes) expect(outcome.span, outcome.decl).toBeDefined()
  })
})
