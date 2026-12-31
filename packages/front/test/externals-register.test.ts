import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { decodeTsirModule } from "@ts-lean/tsir"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { OPAQUE_EXTERNAL } from "../../../tests/support/opaque-call.ts"

// TSIR invariant (spec 005 §2):
//   for every module m: { e.id | e in m.externals } = { c.ext | c is an extCall in m.functions and m.constants }

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

function extCallIds(value: unknown, out: Set<string>): Set<string> {
  if (value === null || typeof value !== "object") return out
  if (Array.isArray(value)) {
    for (const item of value) extCallIds(item, out)
    return out
  }
  const node = value as Record<string, unknown>
  if (node["k"] === "extCall" && typeof node["ext"] === "string") out.add(node["ext"])
  for (const key of Object.keys(node)) extCallIds(node[key], out)
  return out
}

function emitted(module: TsirModule): Set<string> {
  return extCallIds([module.functions, module.constants], new Set<string>())
}

describe("the externals register (T-BUG-06, C03.12)", () => {
  it("lists every opaque call the lowering emitted, modelled or not by the registry", async () => {
    const { program } = await extractProgram("packages/front/test/fixtures/externals-register/tsconfig.json", {
      repoRoot: repositoryRoot(),
    })
    const module = program.modules.find((m) => m.path.endsWith("input.ts"))
    expect(module).toBeDefined()
    if (module === undefined) return
    expect(new Set(module.externals.map((e) => e.id))).toEqual(
      new Set(["x:es/String#prototype.slice", "x:es/ReadonlyArray#prototype.map", OPAQUE_EXTERNAL]),
    )
    // The modelled call is a libCall, not an external.
    const modelled = module.functions.find((f) => f.name === "mapModelled")
    expect(modelled).toBeDefined()
    expect(extCallIds(modelled?.body, new Set<string>()).size).toBe(0)
    expect(JSON.stringify(modelled?.body)).toContain('"k":"libCall"')
    // and the register equals the emitted extCalls
    expect(new Set(module.externals.map((e) => e.id))).toEqual(emitted(module))
  })

  it("equals the extCall ids of the module's declarations over the whole golden corpus", () => {
    const dir = join(repositoryRoot(), "fixtures/golden/tsir")
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion?: unknown }
    const files = readdirSync(dir).filter((name) => name.endsWith(".tsir.json"))
    expect(files.length).toBeGreaterThan(0)
    for (const name of files) {
      const module = decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, name), "utf8")))
      const registered = new Set(module.externals.map((e) => e.id))
      expect({ module: name, ids: [...registered].sort() }).toEqual({ module: name, ids: [...emitted(module)].sort() })
    }
  })
})
