import { expect } from "vitest"
import type { LeanOutcome } from "./lean-probe.ts"

/** What Lean says of a `#guard` whose claim is false. */
export const FALSE_GUARD = "did not evaluate to `true`"

/** What Lean says of a `#guard` it does not run, because the text before it has an error. A control that means that error names both. */
export const NOT_RUN = "cannot evaluate code because"

/** What Lean prints when the evaluation of a guard stops; it goes on with a default value, so what the guard says then is no answer. */
const PANIC = /^(?:PANIC at |Error: index out of bounds|backtrace:)/m

interface LeanError {
  readonly file: string
  readonly message: string
}

/** The errors of a run, each with its whole message (`renderRun` writes them as `file:line:column: severity: message`; an error with a name is `error(lean.name): …`). */
function errorsOf(output: string): readonly LeanError[] {
  const errors: { file: string; message: string }[] = []
  let current: { file: string; message: string } | null = null
  for (const line of output.split("\n")) {
    const [, file, severity, message] = /^(\S.*?):\d+:\d+: (error|warning|info)(?:\([^()]*\))?: (.*)$/.exec(line) ?? []
    if (file !== undefined) {
      current = { file, message: message! }
      if (severity === "error") errors.push(current)
    } else if (current !== null) current.message += `\n${line}`
  }
  return errors
}

/**
 * The control of a probe: Lean rejects the probed text, for the reason the test means (T-P6-428). Each error lies in the probed
 * file and holds one of the texts of `reason`, and each of those is found. So a module that is not there, a name that was changed
 * a line that does not parse or a guard whose evaluation panics fails the test, where "the exit code is not 0" would take it for the rejection.
 * `times`: how many errors there are, when the text holds more than one false claim.
 */
export function expectRejected(outcome: LeanOutcome, reason: string | RegExp | readonly (string | RegExp)[], options: { readonly times?: number; readonly about?: string } = {}): void {
  const reasons = typeof reason === "string" || reason instanceof RegExp ? [reason] : reason
  const says = (text: string, wanted: string | RegExp): boolean => (typeof wanted === "string" ? text.includes(wanted) : wanted.test(text))
  const errors = errorsOf(outcome.output)
  const about = `${options.about === undefined ? "" : `${options.about}\n`}${outcome.output}`
  expect(outcome.status, about).toBe(1)
  expect(PANIC.test(outcome.output), `an evaluation that panicked\n${about}`).toBe(false)
  expect(errors.filter(({ file }) => !/^<([^/>]+)>\/\1\.lean$/.test(file)), `errors outside the probed text\n${about}`).toEqual([])
  expect(errors.filter(({ message }) => !reasons.some((wanted) => says(message, wanted))), `errors of another reason than ${reasons.join(" or ")}\n${about}`).toEqual([])
  expect(reasons.filter((wanted) => !errors.some(({ message }) => says(message, wanted))), `reasons that Lean did not give\n${about}`).toEqual([])
  if (options.times !== undefined) expect(errors, about).toHaveLength(options.times)
}
