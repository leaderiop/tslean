/**
 * INV-EL-021 (T-P5-08, ADR-EL-016, EL-BEH-007 BEH-EL-025): the core models JavaScript and TypeScript constructs
 * without Effect-specific nodes or name recognition, and the Lean semantics of Effect live under `TsLean.Lib.Effect`.
 *
 * What the gate holds, read from the committed sources (no process is started):
 *
 * 1. The TSIR schema has no node kind named after Effect: a library-shaped construct is carried by a generic kind keyed
 *    by a library model id (`libCall.model`, `genBlock.lib`, the `lib` type's `model`).
 * 2. The non-test sources that spell an Effect model id (`pkg:effect/…`) are a CLOSED list: the adapter modules
 *    themselves (front-end adapter and registry area, translator adapter) and the four core dispatch points that route
 *    an Effect model id to the adapter or keep its channel facts. A new file that spells one fails here, so a new
 *    dependency of the core on Effect is a reviewed change of this list and of BEH-EL-025, never a silent one.
 * 3. Only the front-end Effect adapter names the `effect` package's declaration files (`effect/dist/…`): recognition is
 *    by declaration origin, in the adapter.
 * 4. The Lean side: the namespace `TsLean.Lib.Effect` is declared in `lean/TsLean/Lib/Effect.lean` alone; no module of
 *    the foundational library imports it except the umbrella `lean/TsLean.lean`; and the adapter module imports only
 *    core modules (`TsLean.*` outside `TsLean.Lib`) and Lean's own.
 */
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = path.resolve(import.meta.dirname, "..")

function walk(dir: string, keep: (file: string) => boolean, acc: string[] = []): string[] {
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name)
    if (entry.isDirectory()) walk(rel, keep, acc)
    else if (keep(rel)) acc.push(rel)
  }
  return acc
}

const PACKAGES = readdirSync(path.join(ROOT, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

/** Every non-test TypeScript/JavaScript source of every workspace package. */
function packageSources(): string[] {
  const files: string[] = []
  for (const pkg of PACKAGES) {
    const src = `packages/${pkg}/src`
    try {
      readdirSync(path.join(ROOT, src))
    } catch {
      continue
    }
    walk(src, (file) => /\.[cm]?[jt]s$/.test(file) && !file.endsWith(".d.ts"), files)
  }
  return files.sort()
}

const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8")

/** The files allowed to spell an Effect model id (BEH-EL-025). Adapter modules first, then the core dispatch points. */
const EFFECT_MODEL_SPELLERS: ReadonlyArray<string> = [
  // the adapter: front-end lowering and registry area, translator emission
  "packages/front/src/adapters/effect.ts",
  "packages/front/src/registry/effect.ts",
  "packages/translate/src/effect.ts",
  // core dispatch points: each routes an Effect model id to the adapter or reads its channel positions
  "packages/front/src/ownership/external.ts", // R-External: an Effect operand is writable through its success/error channel
  "packages/translate/src/expr.ts", // a `pkg:effect/` libCall is emitted by the translator adapter (`emitEffectCall`)
  "packages/translate/src/types.ts", // the adapter's types map to `TsLean.Lib.Effect` (`effectLeanType`), no codec
  "packages/tsir/src/flows.ts", // a gen block's returns flow to the success channel of its Effect result
]

describe("T-P5-08 INV-EL-021: the core models no library; Effect lives in its adapter", () => {
  it("the TSIR schema has no node kind named after Effect; the generator block is keyed by a library model id", () => {
    const schema = read("packages/tsir/src/schema.ts")
    const kinds = [...schema.matchAll(/k:\s*Schema\.Literal\("([^"]+)"\)/g)].map((m) => m[1]!)
    expect(kinds.length).toBeGreaterThan(20)
    expect(kinds.filter((k) => /effect|layer|fiber|context/i.test(k))).toEqual([])
    expect(schema).toMatch(/k:\s*Schema\.Literal\("genBlock"\),\s*lib:\s*LibModelId/)
  })

  it("only the adapter modules and the listed core dispatch points spell an Effect model id", () => {
    const spellers = packageSources().filter((file) => read(file).includes("pkg:effect/"))
    expect(spellers).toEqual([...EFFECT_MODEL_SPELLERS].sort())
  })

  it("only the front-end Effect adapter names the effect package's declaration files", () => {
    const naming = packageSources().filter((file) => /effect\/dist\//.test(read(file)))
    expect(naming).toEqual(["packages/front/src/adapters/effect.ts"])
  })

  it("TsLean.Lib.Effect is declared in its own module, imported by no core module, and imports only the core", () => {
    const lean = walk("lean/TsLean", (file) => file.endsWith(".lean"))
    const declaring = lean.filter((file) => /^namespace TsLean\.Lib\.Effect\b/m.test(read(file)))
    expect(declaring).toEqual(["lean/TsLean/Lib/Effect.lean"])

    const coreImporters = [...lean, "lean/TsLean.lean"]
      .filter((file) => !file.startsWith("lean/TsLean/Lib/") && !file.startsWith("lean/TsLean/Tests/"))
      .filter((file) => /^import TsLean\.Lib\.Effect\b/m.test(read(file)))
    expect(coreImporters).toEqual(["lean/TsLean.lean"])

    const imports = [...read("lean/TsLean/Lib/Effect.lean").matchAll(/^import (\S+)/gm)].map((m) => m[1]!)
    expect(imports.length).toBeGreaterThan(0)
    expect(imports.filter((name) => name.startsWith("TsLean.Lib.") || (!name.startsWith("TsLean.") && !/^(Std|Init|Lean)\b/.test(name)))).toEqual([])
  })
})
