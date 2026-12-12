// T-P0-78: `s.includes(t)` / `s.includes(t, position)` is the call form `String.includes` (ECMA-262 §22.1.3.8), emitted
// as `TsLean.JsString.includes`: a search over UTF-16 code units from the position clamped to `[0, len]`.
export function has(s: string, t: string): boolean {
  return s.includes(t)
}

export function hasFrom(s: string, t: string, p: number): boolean {
  return s.includes(t, p)
}

// A string-literal receiver is a string value.
export function inLiteral(t: string): boolean {
  return "a\u{1F600}b".includes(t)
}

// A literal needle: the astral character's low surrogate alone.
export function lowHalf(s: string): boolean {
  return s.includes("\uDE00")
}
