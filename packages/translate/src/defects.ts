import { shownText } from "./print.ts"

/** T-P6-464: an error of the translator itself, met while it emitted one function or constant, or its entry of the oracle (T-P6-770). The declaration is refused `TSL-E599`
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

/** Ends a run at the first defect: what the error left half done (names handed out, shapes begun) is never read. */
export class DefectFound extends Error {
  readonly defect: Defect
  constructor(defect: Defect) {
    super("a defect of the translator")
    this.defect = defect
  }
}

/** The most declarations refused `TSL-E599` in one program. Each costs a part of a translation, and so many have one cause. */
export const MOST_DEFECTS = 20

/** Every defect met, in order. Test-only, never exported from the package: a test that meets one it did not ask for fails
 * (`test/support/no-defects.ts`). */
export const defectLog: Defect[] = []

/** Whether the error says that the stack ran out. */
const ranOut = (error: unknown): boolean => error instanceof RangeError && /call stack/i.test(error.message)

export function defectOf(id: string, module: string, error: unknown): Defect {
  const what = error instanceof Error ? (error.name === "Error" ? error.message : `${error.name}: ${error.message}`) : String(error)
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
