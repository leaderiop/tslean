import { translate } from "@ts-lean/translate"
import type { Defect, Translation } from "@ts-lean/translate"
import type { TsirModule } from "@ts-lean/tsir"

/** T-P6-464: what the commands do with an error of the translator itself, in one declaration (`TSL-E599`) or outside of any. It is no
 * refusal like the others: every command that met one says it on standard error, by itself, and ends with {@link DEFECT_EXIT}, whatever
 * else it found. */

/** The exit code of a command that met a defect of ts-lean. */
export const DEFECT_EXIT = 4

/** The exit code of a command that has no result, for a reason that is neither in the program nor in ts-lean. */
export const NO_RESULT_EXIT = 5

/** The run has no result: the TypeScript process was ended under it (T-P6-578), or a file or a folder could not be read (T-P6-757). It says nothing of the project, and nothing is written. */
export class NoResult extends Error {
  override readonly name = "NoResult"
}

/** Is it no result? `FolderChanges` of the Lean module says so of itself: an import of it would bring that module to every test that extracts. */
const isNoResult = (error: unknown): error is Error => error instanceof NoResult || (error instanceof Error && (error as { readonly noResult?: unknown }).noResult === true)

export const noResultLine = (error: Error): string => `error: no result: ${error.message}`

/** The line of the help of a command that extracts. */
export const NO_RESULT_HELP = `  ${NO_RESULT_EXIT}  no result: the TypeScript process was ended from outside, ran out of
     memory, or crashed, or another build changed the compiled files while they
     were read; nothing is written, and it says nothing of the project, unless
     each run ends so: then TypeScript itself fails on it`

/** The defects the commands of this process met since the last {@link failingOnDefects} began, by declaration. */
const met = new Map<string, Defect>()
const INTERNAL = "ts-lean internal error: "

/** An error of the translator, or of the front end under `verify`, that no declaration is refused for: there is no translation. */
export class TranslatorFailure extends Error {
  override readonly name = "TranslatorFailure"
  /** What happened, without the words that say whose error it is. */
  readonly what: string
  constructor(error: unknown) {
    const text = !(error instanceof Error) ? String(error) : error.name === "Error" ? error.message : `${error.name}: ${error.message}`
    const what = text.startsWith(INTERNAL) ? text.slice(INTERNAL.length) : text
    super(`${INTERNAL}${what}`, { cause: error })
    this.what = what
  }
}

/** The failures of this command, by what happened, and whether each is said. */
const failures = new Map<string, { readonly failure: TranslatorFailure; said: boolean }>()

/** `error` as a failure of this command: whatever becomes of it, the command says it and ends with {@link DEFECT_EXIT}. */
export function failureOf(error: unknown): TranslatorFailure {
  if (error instanceof TranslatorFailure) return error
  const failure = new TranslatorFailure(error)
  failures.set(failure.what, { failure, said: false })
  return failure
}

/** What an error that nobody expected says of a run of `verify`: never exit code 1, which is that of a verdict. One of the system (a file that is gone or
 * cannot be read, a full disk) is no result; any other is ours, and its stack is on standard error for the report of it. */
export function unexpected(error: unknown): Error {
  if (isNoResult(error) || error instanceof TranslatorFailure) return error
  if (error instanceof Error && typeof (error as { readonly syscall?: unknown }).syscall === "string") return new NoResult(error.message)
  if (error instanceof Error && error.stack !== undefined) console.error(error.stack)
  return failureOf(error)
}

/** Says a failure with the `line` of a command that has more to say of it; the others are said when the command ends. */
export function sayFailure(what: string, line: string): void {
  const known = failures.get(what)
  if (known === undefined || known.said) return
  known.said = true
  console.error(line)
}

/** The line of a command's help. */
export const DEFECT_HELP = `  ${DEFECT_EXIT}  ts-lean met an error of its own (on standard error; TSL-E599 where it is in
     one declaration): a defect of ts-lean, never one of the program`

export const defectsMet = (): boolean => met.size > 0 || failures.size > 0

export const defectLine = (defect: Defect): string => `${INTERNAL}TSL-E599 ${defect.id}: ${defect.detail}`

/** `translate` for a command: the defects are said on standard error, each once in a command, and an error that ends it is a
 * {@link TranslatorFailure}. */
export function translating(modules: readonly TsirModule[], options: Parameters<typeof translate>[1]): Translation {
  let translation: Translation
  try {
    translation = translate(modules, options)
  } catch (error) {
    throw failureOf(error)
  }
  for (const defect of translation.defects) {
    if (met.has(defect.id)) continue
    met.set(defect.id, defect)
    console.error(defectLine(defect))
  }
  return translation
}

/** The command `run`, ending with {@link DEFECT_EXIT} when a translation has a defect, or an error ended one, and with
 * {@link NO_RESULT_EXIT} on a {@link NoResult}. */
export const failingOnDefects = <Args extends readonly unknown[]>(run: (...args: Args) => Promise<number>) => async (...args: Args): Promise<number> => {
  met.clear()
  failures.clear()
  try {
    const code = await run(...args)
    return defectsMet() ? DEFECT_EXIT : code
  } catch (error) {
    if (isNoResult(error)) {
      console.error(noResultLine(error))
      return NO_RESULT_EXIT
    }
    if (!(error instanceof TranslatorFailure)) throw error
    return DEFECT_EXIT
  } finally {
    for (const [what, { failure }] of failures) sayFailure(what, failure.message)
  }
}
