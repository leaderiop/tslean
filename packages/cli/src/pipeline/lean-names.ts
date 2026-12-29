import { CHAR_LITERAL, blankText, isIdFirst, isIdRest } from "../lean/judge.ts"

/** The names in a Lean source, for a message that says what a proof is about (T-P6-345). The audit does not use it: what is refused is
 * decided by `scanSources`, which follows each reading of a string that Lean may take. */

export interface LeanNames {
  /** The source with its comments, strings and characters blanked. Its names, the quoted ones too, and every offset are kept. */
  readonly code: string
  /** Each name with where it starts and ends, spelled as Lean prints it: components joined by dots, quoted only where they need it (`«f»` is `f`). What follows a `.` that is no part of a name (`(x).f`) is none. */
  readonly names: readonly { readonly name: string; readonly at: number; readonly end: number }[]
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
  const names: { name: string; at: number; end: number }[] = []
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
      if (source[at - 1] !== ".") names.push({ name, at, end })
    } else end = Math.max(restEnd(source, at), at + 1) // a numeral with its letters (`0xaf`), or any other character
    code += source.slice(at, end)
  }
  return { code, names }
}

const PAIRS: Readonly<Record<string, string>> = { "(": ")", "{": "}", "[": "]", "⦃": "⦄", "⟨": "⟩" }

/** Where the bracket at `at` closes, or the end of the code. */
function closing(code: string, at: number): number {
  let depth = 0
  for (let i = at; i < code.length; i += 1) {
    if (Object.hasOwn(PAIRS, code[i]!)) depth += 1
    else if (Object.values(PAIRS).includes(code[i]!) && --depth === 0) return i
  }
  return code.length
}

/** What binds the names after it, on its line. */
const BINDERS = /(?<!\.)\b(?:fun|intros?|rintro|obtain|let|have|replace|set|for|with|next|case|rename_i|r?ext|funext|choose|where|variables?)\b|[λ∀∃Σ]!?|(?<!\|)\|(?!\|)/g
/** What binds a name only where a `:` follows it: `if h : p then`, `cases h : e`. */
const BEFORE_COLON = /(?<!\.)\b(?:by_cases|if|suffices|match|r?cases|generalize)\s+(?=\S+\s*:(?!=))/g
/** `generalize e = x` and `rename p => x` bind at the end. */
const AT_THE_END = /(?<!\.)\b(?:generalize\b[^\n]*?[^:<>=!≠]=|rename\b[^\n]*?=>)(?!=)\s*/g
/** `{x | p}`, `{x : T // p}`, `{x ∈ s | p}` */
const SET = /\{(?=[^{}():=,|\n]*(?::(?!=)|\||\/\/))/g

/** Is the name from `at` to `end` that of an argument or of a field: `f (x := 1)`, `{ x := 1 }`? */
export function isLabel(code: string, at: number, end: number): boolean {
  if (!/^\s*:=/.test(code.slice(end))) return false
  const before = code.slice(0, at).trimEnd()
  if (/[({,]$/.test(before)) return true
  // A field on its own line, or after `with`.
  let depth = 0
  for (let i = before.length - 1; i >= 0; i -= 1) {
    if (Object.hasOwn(PAIRS, code[i]!) && --depth < 0) return code[i] === "{"
    if (Object.values(PAIRS).includes(code[i]!)) depth += 1
  }
  return false
}

/** The names that a proof binds itself: its parameters, which start at `signature`, and what follows a word that binds:
 * names, patterns, and in a bracket what stands before the `:`. A name too many costs a place in a message; one too few names a wrong
 * function. */
export function boundNames({ code, names }: LeanNames, signature: number, until: number): ReadonlySet<string> {
  const starts = new Map(names.map((n) => [n.at, n]))
  const bound = new Set<string>()
  /** `lines`: brackets may go on in the next line. `few`: a `,` or a `|` ends the names, as after `∀` and in `{x | p}`. */
  const read = (from: number, to: number, lines: boolean, few = false): void => {
    let i = from
    while (i < to) {
      const name = starts.get(i)
      const close = PAIRS[code[i]!]
      if (name !== undefined) {
        if (["in", "with", "at"].includes(name.name)) return
        bound.add(name.name)
        i = name.end
      } else if (close !== undefined) {
        const end = Math.min(closing(code, i), to)
        read(i + 1, end, true) // to a `:`
        i = end + 1
      } else if ((code[i] === "\n" && !lines) || (few && /[,|]/.test(code[i]!))) return
      else if (/[\s_,|@]/.test(code[i]!)) i += 1
      else if (code[i] === ".") i += /^\.\w*/.exec(code.slice(i, to))![0].length // `.inl x`
      else return
    }
  }
  read(signature, until, true)
  for (const m of code.matchAll(BINDERS)) {
    const at = m.index + m[0].length
    const everywhere = m[0].startsWith("variable")
    if (at >= until || (!everywhere && at <= signature) || (m[0] === "with" && /^\s+\S+\s*:=/.test(code.slice(at)))) continue // `{ s with x := 1 }`
    const arm = m[0] === "|" ? code.slice(at).search(/=>|\n|$/) : null
    if (arm === null) read(at, until, everywhere, /[∀∃Σ]/.test(m[0]))
    else if (code.startsWith("=>", at + arm)) read(at, at + arm, false)
  }
  const proof = code.slice(signature, until)
  for (const binder of [BEFORE_COLON, AT_THE_END, SET]) for (const m of proof.matchAll(binder)) read(signature + m.index + m[0].length, until, false, binder === SET)
  // Below `where`: the first name of each line that is not further in than the first.
  for (const m of proof.matchAll(/\bwhere[ \t]*\n([ \t]+)[^\n]*(?:\n[ \t]+[^\n]*|\n(?=\s))*/g)) {
    for (const line of m[0].matchAll(/\n([ \t]+)(?=\S)/g)) {
      const name = line[1]!.length <= m[1]!.length ? starts.get(signature + m.index + line.index + line[0].length) : undefined
      if (name !== undefined) bound.add(name.name)
    }
  }
  return bound
}
