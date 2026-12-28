/** Printed text for a reader (EL-COMP-013 §3; T-P6-473). A character that is not seen, or that changes the order in which
 * the text is read, stands as `\u{…}`: a direction mark in a string of a statement would show what follows backwards. */

const NOT_SEEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]|(?! )\p{Zs}/gu
const code = (c: string): string => `\\u{${c.codePointAt(0)!.toString(16)}}`

/** `text` with such characters written out, but its line breaks. */
export const visible = (text: string): string => text.replace(NOT_SEEN, (c) => (c === "\n" ? c : code(c)))

/** The same with its line breaks too: a name with one would write a line of its own into what is printed (T-P6-469). */
export const visibleOnOneLine = (text: string): string => text.replace(NOT_SEEN, code)
