import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

// T-CHK-08 (C09.6): spec 005 §2, an external's `params` are the checker-resolved
// parameter types of its signature at the call, one per declared parameter.

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

describe("externals record their resolved parameter types (T-CHK-08, C09.6)", () => {
  it("lists one resolved parameter per signature parameter, opaque when unmapped", async () => {
    const { program } = await extractProgram("packages/front/test/fixtures/externals-params/tsconfig.json", { repoRoot: repositoryRoot() })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module).toBeDefined()
    const byId = new Map((module?.externals ?? []).map((e) => [e.id as string, e]))
    const kinds = (id: string): string[] => (byId.get(id)?.params ?? []).map((p) => p.k)
    expect(kinds("x:es/String#prototype.slice")).toEqual(["option", "option"])
    expect(kinds("x:es/NumberConstructor#isInteger")).toEqual(["opaque"])
    const isInteger = byId.get("x:es/NumberConstructor#isInteger")
    expect(isInteger?.params[0]).toEqual({ k: "opaque", origin: isInteger?.origin })
    // a rest parameter is one list-typed entry
    expect(kinds("x:es/String#prototype.concat")).toEqual(["array"])
    // a generic callee: the callback is a function type over the instantiated element type
    expect(kinds("x:es/ReadonlyArray#prototype.map")[0]).toBe("fn")
    expect(kinds("x:es/ReadonlyArray#prototype.map")).toEqual(["fn", "opaque"])
    // a package call (`expect.assertions(n: number)`): its origin is the package, the parameter is `num`
    const pkg = [...byId.values()].find((e) => e.origin.k === "package" && e.origin.export === "assertions")
    expect(pkg?.params).toEqual([{ k: "num" }])
  })

  it("the golden corpus records at least one parameter for every external", () => {
    const dir = join(repositoryRoot(), "fixtures/golden/tsir")
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion?: unknown }
    let seen = 0
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".tsir.json"))) {
      const module = decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, name), "utf8")))
      for (const external of module.externals) {
        seen++
        expect({ name, id: external.id, empty: external.params.length === 0 }).toEqual({ name, id: external.id, empty: false })
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})
