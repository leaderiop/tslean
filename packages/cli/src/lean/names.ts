import { CHAR_LITERAL, blankText, isIdFirst, isIdRest } from "./source-scan.ts"

/** The names in a Lean source, for a message that says what a proof is about (T-P6-345). The audit does not use it: what is refused is
 * decided by `scanSources`, which follows each reading of a string that Lean may take. */

export interface LeanNames {
  /** The source with its comments, strings and characters blanked. Its names, the quoted ones too, and every offset are kept. */
  readonly code: string
  /** Each name with its offset, spelled as Lean prints it: components joined by dots, quoted only where they need it (`«f»` is `f`). What follows a `.` that is no part of a name (`(x).f`) is none. */
  readonly names: readonly { readonly name: string; readonly at: number }[]
}

/** Where the block comment at `at` ends; one can hold another. */
function blockEnd(source: string, at: number): number {
  const marks = /\/-|-\//g
  marks.lastIndex = at
  let depth = 0
  for (let m = marks.exec(source); m !== null; m = marks.exec(source)) {
    depth += m[0] === "/-" ? 1 : -1
    if (depth === 0) return marks.lastIndex
  }
  return source.length
}

/** The end of the characters from `at` that can go on a name. */
function restEnd(source: string, at: number): number {
  let end = at
  for (let c = source.codePointAt(end); c !== undefined && isIdRest(c); c = source.codePointAt(end)) end += c > 0xffff ? 2 : 1
  return end
}

/** Where the component of a name at `at` ends, or `at` when none starts there. */
function componentEnd(source: string, at: number): number {
  if (source[at] === "«") return source.indexOf("»", at) + 1 || at
  const first = source.codePointAt(at)
  return first === undefined || !isIdFirst(first) ? at : restEnd(source, at)
}

/** A component as Lean prints it. */
const printed = (source: string, at: number, end: number): string => {
  const inner = source.slice(at + 1, end - 1)
  return source[at] === "«" && inner !== "" && componentEnd(inner, 0) === inner.length ? inner : source.slice(at, end)
}

const STRING = /"(?:[^"\\]|\\[\s\S])*(?:"|$)/y
const RAW_STRING = /r(#*)"[\s\S]*?(?:"\1|$)/y

/** Reads `source` once, from its start: what opens first decides, so the mark of a comment in a string or in a quoted name is none. */
export function leanNames(source: string): LeanNames {
  const names: { name: string; at: number }[] = []
  let code = ""
  /** The end of what `pattern` matches at `at`, or `at`. */
  const matched = (pattern: RegExp, at: number): number => {
    pattern.lastIndex = at
    return pattern.test(source) ? pattern.lastIndex : at
  }
  while (code.length < source.length) {
    const at = code.length
    const two = source.slice(at, at + 2)
    let end = at
    if (two === "--") end = matched(/.*/y, at)
    else if (two === "/-") end = blockEnd(source, at)
    else if (source[at] === '"') end = matched(STRING, at)
    else if (source[at] === "r") end = matched(RAW_STRING, at)
    else if (source[at] === "'") end = at + (CHAR_LITERAL.exec(source.slice(at, at + 12))?.[0].length ?? 0)
    if (end > at) {
      code += blankText(source.slice(at, end))
      continue
    }
    end = componentEnd(source, at)
    if (end > at) {
      let name = printed(source, at, end)
      while (source[end] === ".") {
        const next = componentEnd(source, end + 1)
        if (next === end + 1) break
        name += `.${printed(source, end + 1, next)}`
        end = next
      }
      if (source[at - 1] !== ".") names.push({ name, at })
    } else end = Math.max(restEnd(source, at), at + 1) // a numeral with its letters (`0xaf`), or any other character
    code += source.slice(at, end)
  }
  return { code, names }
}
