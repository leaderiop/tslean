import { shownText } from "./print.ts"
import { TranslatorRefusal } from "./refusal.ts"

/** T-P6-464: an error of the translator itself, met while it emitted one function or constant, or its entry of the oracle (T-P6-770), or one type,
 * its codec or its shape (T-P6-772). The declaration is refused `TSL-E599`
 * and the rest of the program is translated without it. Who reads a translation says each, and does not end as if all were well. */
export interface Defect {
  /** The TSIR id of the declaration. */
  readonly id: string
  /** The TS module path. */
  readonly module: string
  /** What the refusal says. */
  readonly detail: string
  /** What was thrown: anything that is no refusal, a stack overflow included. */
  readonly error: unknown
}

const whatOf = (error: unknown): string => error instanceof Error ? (error.name === "Error" ? error.message : `${error.name}: ${error.message}`) : String(error)

/** Ends a run at the first defect: what the error left half done (names handed out, shapes begun) is never read. */
export class DefectFound extends Error {
  readonly defect: Defect
  constructor(defect: Defect) {
    super(`${defect.id}: ${whatOf(defect.error)}`, { cause: defect.error })
    this.defect = defect
  }
}

/** An error of ours that no declaration can be refused for: it ends the run, and says at which declaration, module or file it was met, so that a user
 * can take that out. */
class EndsTheRun extends Error {}

/** `run()`, the part of the work that belongs to the declaration `id` alone: an error of ours in it is the defect of `id` (T-P6-772). The innermost
 * declaration has it. `isAnswer`: what the caller throws to say something of the program. */
export function blamed<T>(id: string, module: string, run: () => T, isAnswer: (error: unknown) => boolean = () => false): T {
  try {
    return run()
  } catch (error) {
    if (error instanceof DefectFound || isAnswer(error)) throw error
    throw new DefectFound(defectOf(id, module, error))
  }
}

/** {@link blamed} for work that is done for a refused declaration too. Where it is refused for a defect already (`known`), nothing of it is emitted, so
 * nothing needs the answer that the error keeps from us: `undefined`. */
export function blamedOnce<T>(id: string, module: string, known: Pick<ReadonlySet<string>, "has">, run: () => T): T | undefined {
  try {
    return blamed(id, module, run)
  } catch (error) {
    if (error instanceof DefectFound && error.defect.id === id && known.has(id)) return undefined
    throw error
  }
}

/** `run()`, work on `place` whose error leaves no text that can be trusted, for who depends on it is not known: it ends the run by name. */
export function endingAt<T>(place: string, run: () => T): T {
  try {
    return run()
  } catch (error) {
    if (error instanceof DefectFound || error instanceof EndsTheRun) throw error
    const what = whatOf(error)
    const said = "ts-lean internal error: "
    throw new EndsTheRun(shownText(`${said}${place}: ${what.startsWith(said) ? what.slice(said.length) : what}`), { cause: error })
  }
}

/** A refusal is the answer of a declaration whose emission asked for the type. */
export const isRefusal = (error: unknown): boolean => error instanceof TranslatorRefusal

/** The most declarations refused `TSL-E599` in one program. Each costs a part of a translation, and so many have one cause. */
export const MOST_DEFECTS = 20

/** Every defect met, in order. Test-only, never exported from the package: a test that meets one it did not ask for fails
 * (`test/support/no-defects.ts`). */
export const defectLog: Defect[] = []

/** Whether the error says that the stack ran out. */
const ranOut = (error: unknown): boolean => error instanceof RangeError && /call stack/i.test(error.message)

export function defectOf(id: string, module: string, error: unknown): Defect {
  const what = whatOf(error)
  const detail = ranOut(error)
    ? `ts-lean ran out of stack in this declaration (${what}). This is not a missing feature: with a larger stack, or on another machine, the declaration may be translated`
    : `a defect of ts-lean, not of the program: ${what}`
  return { id, module, detail: shownText(detail), error }
}

/** `translation` for a reader that keeps what it reads, a committed file or a figure: it takes none with a defect. */
export function withoutDefects<T extends { readonly defects: readonly Defect[] }>(translation: T): T {
  const { defects } = translation
  if (defects.length > 0) throw new Error(`TSL-E599 ${defects.map((d) => `${d.id}: ${d.detail}`).join("; ")}`, { cause: defects[0]!.error })
  return translation
}
