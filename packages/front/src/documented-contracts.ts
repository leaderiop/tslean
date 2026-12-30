/* A contract in the words of a comment, `@requires n >= 1` in JSDoc or behind `//` (T-P6-697). ts-lean reads only `//@`, so it is none of its own; but who wrote it
 * may take it for one, and an input that it forbids shows no fault of the function. `@requires` is a tag of JSDoc too, which names a module. */

export interface DocumentedContract {
  readonly tag: "requires" | "ensures" | "exact"
  /** The text behind the tag, on one line. */
  readonly text: string
  /** Where the tag begins and its text ends, in the comment. */
  readonly start: number
  readonly end: number
  /** Whether it has an operator of a condition. */
  readonly isCondition: boolean
}

/** A tag at the beginning of a line of the comment, or behind a space. `{@link …}` and a name in backquotes are none. */
const TAGS = /(?:^[\s*/]*|\s)@(\p{L}+)(?![\p{L}\p{N}_$-])/gmu

const NAMES: ReadonlyMap<string, DocumentedContract["tag"]> = new Map([
  ["requires", "requires"], ["require", "requires"], ["ensures", "ensures"], ["ensure", "ensures"], ["exact", "exact"],
])

/** `a < b`, `a === b`, `a && b`, `!a`, `n ≥ 1`; an arrow is none. */
const CONDITION = /(?:^|[^=<>!&|-])(?:[<>]=?|[!=]={1,2}|&&|\|\||[≤≥≠])\s*[^\s=<>&|]|(?:^|[\s(])![\p{L}_$(]/u

/** Whether a comment with a documented contract can be in the text. */
export const hasContractTag = (text: string): boolean => /@(?:requires?|ensures?|exact)(?![\p{L}\p{N}_$-])/iu.test(text)

/** The contracts in the words of the comment `text`, which begins with its `//` or `/*`. One that names a module is none. */
export function documentedContracts(text: string): readonly DocumentedContract[] {
  const found: DocumentedContract[] = []
  if (!hasContractTag(text)) return found
  const last = text.startsWith("/*") && text.endsWith("*/") ? text.length - 2 : text.length
  for (const match of text.matchAll(TAGS)) {
    const tag = NAMES.get(match[1]!.toLowerCase())
    if (tag === undefined) continue
    const from = match.index + match[0].length
    // Its text ends at the next tag, at an empty line and with the comment.
    const rest = text.slice(from, last)
    const stop = rest.search(/\s@\p{L}|(?:\r\n?|[\n\u2028\u2029])[ \t*]*(?:[\r\n\u2028\u2029]|$)/u)
    const own = (stop === -1 ? rest : rest.slice(0, stop)).replace(/[\s*]+$/, "")
    const said = own.replace(/[\r\n\u2028\u2029]+[ \t]*\*?/g, " ").replace(/\s+/g, " ").replace(/^[\s:]+/, "")
    if (said === "" || /^(?:\{@\w+ )?module:/.test(said)) continue
    found.push({ tag, text: said, start: from - match[1]!.length - 1, end: from + own.length, isCondition: CONDITION.test(said) })
  }
  return found
}

/** Whether `text` speaks of one of `names`, the parameters of a function. The word `a` is a parameter only where a condition can go on behind it. */
export function speaksOf(text: string, names: ReadonlySet<string>): boolean {
  for (const { 0: word, index } of text.matchAll(/[\p{ID_Start}_$][\p{ID_Continue}$]*/gu)) {
    if (!names.has(word)) continue
    if (word !== "a" || !/^\s+(?!(?:is|are|must|has|in|not|and|or|should|may|cannot)\b)\p{L}/u.test(text.slice(index + 1))) return true
  }
  return false
}
