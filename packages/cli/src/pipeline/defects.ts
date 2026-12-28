import type { Defect, Translation } from "@ts-lean/translate"

/** T-P6-464: what the commands do with an error of the translator itself (`TSL-E599`). It is no refusal like the others: every
 * command that met one says it on standard error, by itself, and ends with {@link DEFECT_EXIT}, whatever else it found. */

/** The exit code of a command that met a defect of ts-lean. */
export const DEFECT_EXIT = 4

/** The defects the commands of this process met since the last {@link failingOnDefects} began, by declaration. */
const met = new Map<string, Defect>()

/** The line of a command's help. */
export const DEFECT_HELP = `  ${DEFECT_EXIT}  ts-lean met an error of its own in a declaration (TSL-E599, on standard
     error): a defect of ts-lean, never one of the program`

export const defectsMet = (): boolean => met.size > 0

export const defectLine = (defect: Defect): string => `ts-lean internal error: TSL-E599 ${defect.id}: ${defect.detail}`

/** `translation`, its defects said on standard error, each once in a command. */
export function sayingDefects(translation: Translation): Translation {
  for (const defect of translation.defects) {
    if (met.has(defect.id)) continue
    met.set(defect.id, defect)
    console.error(defectLine(defect))
  }
  return translation
}

/** The command `run`, ending with {@link DEFECT_EXIT} when a translation it read has a defect. */
export const failingOnDefects = <Args extends readonly unknown[]>(run: (...args: Args) => Promise<number>) => async (...args: Args): Promise<number> => {
  met.clear()
  const code = await run(...args)
  return met.size === 0 ? code : DEFECT_EXIT
}
