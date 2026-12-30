/* A contract in the words of a comment, `@requires n >= 1` in JSDoc or behind `//` (T-P6-697). ts-lean reads only `//@`, so it is none of its own; but who wrote it
 * may take it for one, and an input that it forbids shows no fault of the function. So each contract word in a comment counts, wherever it stands, and what
 * does not count is what is known to be no condition. */

export interface DocumentedContract {
  readonly tag: "requires" | "ensures" | "exact"
  /** The text behind the tag, on one line; empty when none follows. */
  readonly text: string
  /** Where the tag begins and its text ends, in the comment. */
  readonly start: number
  readonly end: number
  /** Whether the comment says that it is about the file. */
  readonly isOfFile: boolean
}

const TAGS = /@(\p{L}+)(?![\p{L}\p{N}_$-])/gu

const NAMES: ReadonlyMap<string, DocumentedContract["tag"]> = new Map([
  ["requires", "requires"], ["require", "requires"], ["ensures", "ensures"], ["ensure", "ensures"], ["exact", "exact"],
])

/** A tag that ends the text before it. `@scope/name` is a package. */
const NEXT_TAG = /(?:^|\s)@\p{L}[\p{L}\p{N}_$-]*(?![\p{L}\p{N}_$/-])/u

/** That, or a contract word that touches the text before it. */
const ANY_TAG = new RegExp(`${NEXT_TAG.source}|@(?:requires?|ensures?|exact)(?![\\p{L}\\p{N}_$-])`, "iu")

const OF_FILE = /(?:^|[\s*])@(?:file|fileoverview|module|packageDocumentation)(?![\p{L}\p{N}_$-])/u

/** `a < b`, `!a`, `n ≥ 1`, a call, `instanceof`, and a name alone; an arrow is none. */
const CONDITION = /(?:^|[^=<>!&|-])(?:[<>]=?|[!=]={1,2}|&&|\|\||[≤≥≠])\s*[^\s=<>&|]|(?:^|[\s(])![\p{L}_$(]|[\p{L}\p{N}_$]\(|\sinstanceof\s|^[\p{L}\p{N}_$.[\]?!]+$/u

/** Whether `text` can be a condition. Of any other it is certain that it is prose. */
export const isCondition = (text: string): boolean => CONDITION.test(text)

/** Whether a comment with a documented contract can be in the text. */
export const hasContractTag = (text: string): boolean => /@(?:requires?|ensures?|exact)(?![\p{L}\p{N}_$-])/iu.test(text)

/** `text` without the characters at its end of which `cut` is true. By hand: a pattern reads a long run of them again from each place in it. */
function withoutEnd(text: string, cut: RegExp): string {
  let end = text.length
  while (end > 0 && cut.test(text[end - 1]!)) end--
  return text.slice(0, end)
}

/** The contracts in the words of the comment `text`, which begins with its `//` or `/*`, those from the place `begin` on. `below`: the text of the `//` comments
 * in the lines directly below, where the last of them can go on. */
export function documentedContracts(text: string, begin = 0, below: () => string = () => ""): readonly DocumentedContract[] {
  const found: DocumentedContract[] = []
  if (!hasContractTag(text)) return found
  const isOfFile = OF_FILE.test(text)
  const last = text.startsWith("/*") && text.endsWith("*/") ? text.length - 2 : text.length
  const words = [...text.matchAll(TAGS)].flatMap(({ 0: word, 1: name, index }) => {
    const tag = NAMES.get(name!.toLowerCase())
    return tag === undefined || index < begin ? [] : [{ tag, index, behind: index + word.length }]
  })
  for (const [i, { tag, index, behind }] of words.entries()) {
    const next = words[i + 1]?.index
    const own = text.slice(behind, next ?? last)
    const stop = NEXT_TAG.exec(own)
    const ended = withoutEnd(stop === null ? own : own.slice(0, stop.index), /[\s*]/)
    const more = stop === null && next === undefined ? below() : ""
    const said = `${ended}\n${more}`.replace(/[\r\n\u2028\u2029]+[ \t]*\*?/g, " ").replace(/\s+/g, " ").replace(/^[\s:]+/, "").trim()
    found.push({ tag, text: said, start: index, end: behind + ended.length, isOfFile })
  }
  return found
}

/** What the `//` comments `lines` say, up to the next tag. */
export function saidBelow(lines: Iterable<string>): string {
  const said: string[] = []
  for (const line of lines) {
    const own = line.replace(/^\/\/+/, "")
    const stop = own.search(ANY_TAG)
    said.push(stop === -1 ? own : own.slice(0, stop))
    if (stop !== -1) break
  }
  return said.join(" ")
}

const TOKENS = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\d[\p{L}\p{N}_.]*|[\p{L}\p{N}_$]+|\S/gu

/** Whether two conditions are the same, token by token, but for a point or a semicolon at the end. */
export function isSameCondition(a: string, b: string): boolean {
  const tokensOf = (text: string): string => JSON.stringify(withoutEnd(text, /[\s;.]/).match(TOKENS))
  return tokensOf(a) === tokensOf(b)
}

/** Whether `text` names a module, with prose behind it or none: `module:x`, `./x`, `node:fs`, `@scope/name`, or one of `imported`, what the file imports from.
 * Such a word that is a parameter too (`names`) is none. */
export function namesModule(text: string, imported: ReadonlySet<string>, names: ReadonlySet<string>): boolean {
  const [, name, rest] = /^(?:\{@\w+ )?(\S+?)\}?(?:\s+([^]*))?$/.exec(text) ?? []
  if (name === undefined || (rest !== undefined && (isCondition(rest) || speaksOf(rest, names)))) return false
  return /^(?:module:|node:|\.{1,2}\/|@[\p{L}\p{N}_.-]+\/)[^\s]/u.test(name) || (imported.has(name) && !names.has(name))
}

/** Whether `text` says which version of something is needed: `node >= 18`, `typescript ^5.2`. */
export const isVersion = (text: string, names: ReadonlySet<string>): boolean =>
  /^[\p{L}_$][\p{L}\p{N}_$.@/-]*\s*(?:[<>]=?|={1,3}|[\^~]|\s)\s*v?\d[\p{L}\p{N}.+-]*$/u.test(text) && !speaksOf(text, names)

/** Whether `text` has one of `names`, the parameters of a function, as a word. */
function speaksOf(text: string, names: ReadonlySet<string>): boolean {
  return (text.match(/[\p{ID_Start}_$][\p{ID_Continue}$]*/gu) ?? []).some((word) => names.has(word))
}
