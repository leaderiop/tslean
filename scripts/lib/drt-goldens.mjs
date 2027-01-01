/**
 * The TSIR goldens as a run of the DRT mutation check gets them (T-P6-402, D-35). The gate is run on a copy that
 * {@link writeRunGoldens} writes, never on the committed files, and the key of a result (`drt-mutation-key.mjs`) is made of the
 * texts of that copy. So what is left out here cannot decide a result: the gate cannot read it.
 *
 * Left out, each as the empty value its strict decoder asks for:
 *
 * - of the `assumptions` of a module, all but those that say what no case may hand in (`assumptionsOfRun`, T-P6-839): the others are what the report
 *   of `ts-lean verify` states of it.
 * - of the manifest, all but the versions, the list of the modules and the schemas an argument is drawn from.
 *
 * Every other field stays, by omission and not by a list of what is kept: a new field of the TSIR is in the copy and in the
 * key. The goldens hold no `contentHash`: it is a field of the program document alone.
 *
 * This module is an input of every result (`drt-mutant-run.mjs`).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { assumptionsOfRun } from "../../packages/cli/src/pipeline/drt-corpus.ts"
import { toCanonicalJson } from "../../packages/tsir/src/canonical.ts"
import { MANIFEST_FILE, PROGRAM_INDEX } from "../../packages/tsir/src/goldens.ts"

/** A module document without what the gate has no use for. */
export const moduleOfRun = (module) => ({ ...module, assumptions: assumptionsOfRun(module.assumptions) })
/** The manifest without what the gate has no use for. */
export const manifestOfRun = (manifest) => ({ ...manifest, source: "", scope: "", refused: [], typeSpans: [], errorDiagnostics: [], realmReliances: [] })

/** The files of the goldens under `dir` as a run gets them: their texts by name. The same document written another way gives the same
 * text. */
export function runGoldens(dir) {
  const names = readdirSync(dir).filter((name) => name.endsWith(".json") && name !== PROGRAM_INDEX).sort()
  return new Map(names.map((name) => {
    const document = JSON.parse(readFileSync(join(dir, name), "utf8"))
    return [name, toCanonicalJson(name === MANIFEST_FILE ? manifestOfRun(document) : moduleOfRun(document))]
  }))
}

/** Writes them to the directory `to`, for `ts-lean drt --tsir`. A root without goldens has none to write, and the gate says so. */
export function writeRunGoldens(dir, to) {
  if (!existsSync(dir)) return
  for (const [name, text] of runGoldens(dir)) writeFileSync(join(to, name), text)
}
