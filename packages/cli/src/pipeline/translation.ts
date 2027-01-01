import { idModule } from "@ts-lean/tsir"
import type { GoldenManifest, TsirModule } from "@ts-lean/tsir"
import { buildSourceMap, renderSourceMap, translate } from "@ts-lean/translate"
import type { Translation } from "@ts-lean/translate"
import { LAYOUT_CODE, ProjectRefused, moduleSpan } from "../corpus.ts"
import { failureOf, meet } from "./defects.ts"
import { CORPUS } from "./layout.ts"

/** The translation for the commands, and the Lean corpus that it makes: `TsLeanCorpus.lean` and `TsLeanCorpus/**` (modules, source maps, externals, shapes,
 * DRT oracles), or the same tree under another root namespace for another project (T-P2-43). Who only extracts, compares files or
 * builds Lean takes `corpus.ts` and `defects.ts`, and the translator is not loaded (T-P6-838). */

/** `translate` for a command: the defects are said on standard error, each once in a command, and an error that ends it is a `TranslatorFailure`. */
export function translating(modules: readonly TsirModule[], options: Parameters<typeof translate>[1]): Translation {
  let translation: Translation
  try {
    translation = translate(modules, options)
  } catch (error) {
    throw failureOf(error)
  }
  meet(translation.defects)
  return translation
}

/** The Lean corpus of decoded modules (T-P2-09): paths are relative to the
 * Lean source root (`TsLeanCorpus.lean`, `TsLeanCorpus/<M>.lean`, …).
 * `reverse` is the determinism gate's order perturbation (T-P2-14); `root`
 * generates the tree under a root namespace (`<root>.lean`, `<root>/**`,
 * every name `<root>.…`; the corpus is `TsLeanCorpus`). Throws
 * {@link ProjectRefused} (`TSL-E510`) when the modules do not fit the layout
 * (`LeanNames.layoutProblems`), or (`TSL-E511`) when their type declarations
 * alone import one another in a cycle: the translator's `projectRefusals`.
 * The modules are translated as ONE program (`translate()`, T-P2-55):
 * each module imports every module whose declarations its Lean text names.
 * The source maps are built from the translation's per-declaration outcomes
 * (`buildSourceMap`); {@link leanCorpusTranslation} also returns the
 * `Translation`, for a caller that reads module identities or outcomes. */
export function leanCorpusTranslation(
  manifest: Pick<GoldenManifest, "refused">,
  decoded: readonly TsirModule[],
  options: { readonly reverse?: boolean; readonly prefix?: string; readonly root: string; readonly gaveUp?: ReadonlyMap<string, string> },
): { readonly files: Readonly<Record<string, string>>; readonly translation: Translation } {
  const prefix = options.prefix ?? CORPUS.scopePrefix
  const root = options.root
  const ordered = [...decoded].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  if (options.reverse === true) ordered.reverse()
  const covered = ordered.filter((mod) => mod.path.startsWith(prefix))
  const translation = translating(covered, { root, ...(options.gaveUp === undefined ? {} : { gaveUp: options.gaveUp }) })
  if (translation.projectRefusals.length > 0) {
    const layout = translation.projectRefusals.filter((r) => r.code === LAYOUT_CODE)
    const refusals = layout.length > 0 ? layout : translation.projectRefusals
    throw new ProjectRefused(layout.length > 0 ? "Lean layout refused" : "import cycle refused", refusals.map((r) => ({ code: r.code, message: r.message, span: moduleSpan(r.module) })))
  }
  const files: Record<string, string> = { ...translation.files }
  for (const mod of covered) {
    const identity = translation.modules.get(mod.path)!
    // Every emitted or translator-refused declaration carries its TSIR span on
    // its outcome (a type's since tsir/0.10, T-P0-27); the front end's refusals
    // come from the manifest.
    const ofModule = (row: { readonly decl: string }): boolean => idModule(row.decl) === mod.path
    files[identity.file.replace(/\.lean$/, ".sourcemap.json")] = renderSourceMap(
      buildSourceMap(translation, mod.path, { refused: manifest.refused.filter(ofModule) }),
    )
  }
  return { files, translation }
}

/** {@link leanCorpusTranslation}'s files. */
export function leanCorpusFiles(...args: Parameters<typeof leanCorpusTranslation>): Readonly<Record<string, string>> {
  return leanCorpusTranslation(...args).files
}
