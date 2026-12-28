import { translate } from "@ts-lean/translate"
import type { Defect, Translation } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"

/** T-P6-464: what the commands do with an error of the translator itself, in one declaration (`TSL-E599`) or outside of any. It is no
 * refusal like the others: every command that met one says it on standard error, by itself, and ends with {@link DEFECT_EXIT}, whatever
 * else it found. */

/** The exit code of a command that met a defect of ts-lean. */
export const DEFECT_EXIT = 4

/** The defects the commands of this process met since the last {@link failingOnDefects} began, by declaration. */
const met = new Map<string, Defect>()
/** The errors that ended a translation, by what was said of them, since then too. */
const ended = new Set<string>()

/** An error of the translator that no declaration is refused for: there is no translation. Its text is said already, and whoever turns
 * errors into a result of its own (no oracle, a refused input) lets it through. */
export class TranslatorFailure extends Error {
  override readonly name = "TranslatorFailure"
}

/** The line of a command's help. */
export const DEFECT_HELP = `  ${DEFECT_EXIT}  ts-lean met an error of its own (on standard error; TSL-E599 where it is in
     one declaration): a defect of ts-lean, never one of the program`

export const defectsMet = (): boolean => met.size > 0 || ended.size > 0

const INTERNAL = "ts-lean internal error: "

export const defectLine = (defect: Defect): string => `${INTERNAL}TSL-E599 ${defect.id}: ${defect.detail}`

/** `translate` for a command: the defects are said on standard error, each once in a command, and so is an error that ends it. */
export function translating(modules: readonly TsirModule[], options: Parameters<typeof translate>[1]): Translation {
  let translation: Translation
  try {
    translation = translate(modules, options)
  } catch (error) {
    const what = !(error instanceof Error) ? String(error) : error.name === "Error" ? error.message : `${error.name}: ${error.message}`
    const said = what.startsWith(INTERNAL) ? what : `${INTERNAL}${what}`
    if (!ended.has(said)) console.error(said)
    ended.add(said)
    throw new TranslatorFailure(said, { cause: error })
  }
  for (const defect of translation.defects) {
    if (met.has(defect.id)) continue
    met.set(defect.id, defect)
    console.error(defectLine(defect))
  }
  return translation
}

/** The command `run`, ending with {@link DEFECT_EXIT} when a translation has a defect, or an error ended it. */
export const failingOnDefects = <Args extends readonly unknown[]>(run: (...args: Args) => Promise<number>) => async (...args: Args): Promise<number> => {
  met.clear()
  ended.clear()
  try {
    const code = await run(...args)
    return defectsMet() ? DEFECT_EXIT : code
  } catch (error) {
    if (!(error instanceof TranslatorFailure)) throw error
    return DEFECT_EXIT
  }
}
