import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import type { GoldenManifest, TsirModule } from "@ts-lean/tsir"
import { GoldenError, decodeGoldens } from "@ts-lean/tsir"

/** Read committed goldens strictly: the fs adapter over `decodeGoldens`
 * (`@ts-lean/tsir`, T-PIPE-10), which owns every check. Its refusals carry
 * the file name inside the directory; this prefixes them with `dir`. Apart from
 * `corpus.ts`, which brings the whole translator (T-P6-834). */
export function readTsirGoldens(dir: string): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] } {
  try {
    return decodeGoldens({ list: () => readdirSync(dir), read: (name) => readFileSync(join(dir, name), "utf8") })
  } catch (e) {
    if (e instanceof GoldenError) throw new Error(`${dir}/${e.message}`)
    throw e
  }
}
