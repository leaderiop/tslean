// T-P6-99: `s.trim()`, `s.trimStart()` and `s.trimEnd()` are the call forms `String.trim`, `String.trimStart` and
// `String.trimEnd` (ECMA-262 §22.1.3.32 to .34), emitted as the total functions of the same name of `TsLean.JsString`.
export function trimmed(s: string): string {
  return s.trim()
}

export function trimmedStart(s: string): string {
  return s.trimStart()
}

export function trimmedEnd(s: string): string {
  return s.trimEnd()
}

// A receiver of a string-literal type is a string value.
export function literal(): string {
  const s = "\uFEFF a b\u200B\u2029"
  return s.trim()
}

// Under an optional chain the call is applied to the payload.
export function optional(s: string | undefined): string | undefined {
  return s?.trim()
}

// tempo@e80e7f2 `src/date.ts`'s `date()`, in shape: the parameter is reassigned to its trimmed text, and the function's
// one throw is its own error (the opaque external could throw anything, `TSL-E240`).
export function nonEmpty(input: string): string {
  let text = input
  text = text.trim()
  if (text === "") throw new Error(`blank (${input.length})`)
  return text
}
