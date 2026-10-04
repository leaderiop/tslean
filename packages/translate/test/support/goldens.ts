import { readFileSync } from "node:fs"
import { join } from "node:path"
import { decodeTsirModule } from "@ts-lean/tsir"
import type { SourceSpan, TsirModule } from "@ts-lean/tsir"

/** The committed TSIR goldens as a translator test reads them (T-PIPE-05, C07.7). Tests outside `packages/cli`
 * must not import the cli package's sources (ADR-EL-002; check step 82 rule (c)), so this reads the manifest's module list
 * and the rows the source-map tests use, and decodes every module through the strict `decodeTsirModule`. The strict
 * manifest decoder and the orphan check stay in `readTsirGoldens` (the cli package's `corpus.ts`), which the
 * golden generator's `--check` runs. */
export interface Goldens {
  readonly manifest: {
    readonly refused: readonly { readonly decl: string; readonly codes: readonly string[]; readonly span?: SourceSpan | undefined }[]
    readonly typeSpans: readonly { readonly decl: string; readonly span: SourceSpan }[]
  }
  readonly modules: readonly TsirModule[]
}

const goldenFileName = (modulePath: string): string => `${modulePath.replaceAll("/", "__").replace(/\.ts$/, "")}.tsir.json`

export function readTsirGoldens(dir: string): Goldens {
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion: string; modules: string[]; refused: Goldens["manifest"]["refused"]; typeSpans: Goldens["manifest"]["typeSpans"] }
  const modules = manifest.modules.map((path) => {
    const mod = decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, goldenFileName(path)), "utf8")))
    if (mod.path !== path) throw new Error(`${dir}: ${goldenFileName(path)} holds module ${mod.path}, manifest names ${path}`)
    return mod
  })
  return { manifest: { refused: manifest.refused, typeSpans: manifest.typeSpans }, modules }
}
