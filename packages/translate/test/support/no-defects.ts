import { afterAll, afterEach } from "vitest"
import { defectLog } from "../../src/defect-log.ts"
import type { Defect } from "../../src/defects.ts"

export { defectLog }

/** The setup of every test file (T-P6-464): a declaration refused `TSL-E599` is an error of the translator, so a test that meets one and does
 * not ask for it by name ({@link defectsOf}) fails, whatever it looks at itself. */

/** What `run` gives, and the defects it met. */
export function defectsOf<T>(run: () => T): { readonly result: T; readonly defects: readonly Defect[] } {
  const before = defectLog.length
  const result = run()
  return { result, defects: defectLog.splice(before) }
}

/** The message of the one error the translator meets in `run`. */
export function defectMet(run: () => unknown): string {
  const { defects } = defectsOf(run)
  if (defects.length !== 1) throw new Error(`${defects.length} errors of the translator where a test asks for one`)
  return (defects[0]!.error as Error).message
}

const none = (): void => {
  const met = defectLog.splice(0)
  if (met.length > 0) throw new Error(`a test met an error of the translator and did not ask for it (TSL-E599):\n${met.map((d) => `${d.id}: ${d.detail}`).join("\n")}`, { cause: met[0]!.error })
}
afterEach(none)
afterAll(none)
