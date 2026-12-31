/** Translator refusals (the `TSL-E500`–`TSL-E599` block of EL-COMP-008).
 *
 * The translator never drops a construct it cannot emit: emitting a comment in
 * place of a statement compiles, and silently computes as if the statement were
 * absent (T-P4-02 found `while` loops emitted as `-- loop: …`, T-P2-32). A
 * construct outside the emitted subset raises a {@link TranslatorRefusal};
 * `funs.ts` catches it at the declaration, emits the registered refusal line
 * `-- TSL-E5NN: …` in place of the whole declaration (no `def`), and refuses
 * every declaration of the program that uses it (`TSL-E507`), so the emitted
 * Lean still elaborates and the source map (`sourcemap.ts`) and the oracle
 * (`oracle.ts`) report the refusal with its code. Every code has a row in
 * `spec/components/008-tsl-diagnostics.md` (CCR-EL-159). */

import { idName } from "@ts-lean/tsir"
import { lineCommentText, shownText } from "./print.ts"

export const TRANSLATOR_CODES = {
  "TSL-E500": "The translator has no emission for this TSIR construct.",
  "TSL-E501": "The function writes into a parameter that is not proven uniquely owned (or that escapes), or passes its own parameter at a mutated position of a backward function without returning it: the update cannot be returned to the caller.",
  "TSL-E502": "A module constant has a fallible initialiser (it is not a pure term).",
  "TSL-E503": "A type alias recurses through aliases and containers only; it denotes no inductive family.",
  "TSL-E504": "`return`, `break` or `continue` inside a `finally` block.",
  "TSL-E505": "A `try` statement that assigns a local declared outside it calls a function that writes back to its arguments, or sits in a function that writes back to its parameters: the throw path cannot carry the local.",
  "TSL-E506": "A `break` leaves a `switch` case from a position the translator cannot restructure.",
  "TSL-E507": "The declaration uses a function or constant the translator refused, or a type refused for an error of ts-lean itself, or a declaration the translated program does not contain.",
  "TSL-E508": "A local is declared without an initialiser and its type has no `undefined`.",
  "TSL-E509": "A thrown value's type has no `tsl-value/0` form (null, bigint, a function, an option of null, an alias-only cycle, or a refused declaration).",
  "TSL-E511": "The declaration mentions a declaration of another module on the same import cycle; a Lean import cannot be cyclic.",
  "TSL-E512": "A value flows into a declared type the translation cannot convert to.",
  "TSL-E599": "ts-lean met an error of its own in this declaration. It is a defect of ts-lean, not of the program.",
} as const

export type TranslatorCode = keyof typeof TRANSLATOR_CODES

/** A construct the translator refuses; `detail` says what and why. */
export class TranslatorRefusal extends Error {
  readonly code: TranslatorCode
  readonly detail: string

  constructor(code: TranslatorCode, said: string) {
    const detail = shownText(said)
    super(`${code}: ${detail}`)
    this.name = "TranslatorRefusal"
    this.code = code
    this.detail = detail
  }
}

/** Refuse the enclosing declaration. */
export function refuse(code: TranslatorCode, detail: string): never {
  throw new TranslatorRefusal(code, detail)
}

/** The names of a refusal's text for the bindings `ids`, as the source spells them: `` `x`, `y` `` (T-P6-252). A declaration is
 * emitted from a function whose local ids were chosen for Lean (`l:some#0`, `l:x#2`; `scoped-names.ts`), and the source
 * contains none of them. Two bindings of one spelling are named once. */
export function inSource(ids: readonly string[]): string {
  return [...new Set(ids.map(idName))].map((name) => `\`${name}\``).join(", ")
}

/** Exhaustiveness guard: a TSIR kind added to the schema without an emission
 * is a compile error at the `switch`, and an internal error if a producer
 * hands one over anyway — never a silently dropped node. */
export function assertNever(value: never, what: string): never {
  throw new Error(`ts-lean internal error: no emission for ${what} ${JSON.stringify((value as { readonly k?: unknown }).k)}`)
}

/** The refusal line placed instead of a declaration (`sourcemap.ts` reads it
 * back: `-- <code>: <kind> <name>: <detail>`). */
export function refusalLine(code: TranslatorCode, kind: "function" | "constant", name: string, detail: string): string {
  return `-- ${code}: ${kind} ${lineCommentText(name)}: ${lineCommentText(detail.replaceAll("\n", " "))}`
}
