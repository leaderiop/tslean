/** An opaque call for the tests that need one, whichever it is (T-P6-328).
 *
 * `toLocaleString` writes a number as the machine's locale says, so the program does not fix its result and no model can give it.
 * A built-in that has no model only because nobody wrote it yet is a bad example: the day it gets one, every test that used it
 * says something else. A test about a built-in by its name keeps that built-in. */

/** A TypeScript expression of type `boolean` over the `number` that the variable `n` holds. (On a property, `s.length.toLocaleString()`, the call
 * is refused, TSL-E214.) */
export const opaqueJudgement = (n: string): string => `${n}.toLocaleString() === "1"`

/** The external of that call. A fixture that is a file of its own writes the expression itself. */
export const OPAQUE_EXTERNAL = "x:es/Number#prototype.toLocaleString"

/** The member that is called, as the report writes an operation. It may stop for a fraction too, which it would print. */
export const OPAQUE_OPERATION = "Number.toLocaleString"
