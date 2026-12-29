/** The files of a program, moved by a comment at their start, so that the front end sees the same code at other positions (T-P6-660). */

export type Files = Readonly<Record<string, string>>

/** `text` with `by` characters before it: a comment. */
export function moved(text: string, by: number): string {
  if (by === 0) return text
  if (by < 5) throw new Error(`a comment and its line end take 5 characters, not ${by}`)
  return `/*${"x".repeat(by - 5)}*/\n${text}`
}

/** A word of a file, with the space before it: a node begins where the last token ended. */
interface Word {
  readonly text: string
  readonly at: number
}
const wordsOf = (text: string): readonly Word[] => [...text.matchAll(/\s*[A-Za-z_$][\w$]*/g)].map((found) => ({ text: found[0], at: found.index }))

/** A sequence of numbers from 0 to 1 that a seed gives (mulberry32). */
export function numbersOf(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let x = Math.imul(state ^ (state >>> 15), state | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** The files where no position of one is a position of another. */
export function apart(files: Files): Files {
  let end = 5
  return Object.fromEntries(Object.entries(files).map(([name, text]) => {
    const from = moved(text, end)
    end = from.length + 5
    return [name, from]
  }))
}

/** The files where a word of each stands where the same word of a file before it stands; `undefined`: no two have one. */
export function meeting(files: Files, next: () => number): { readonly files: Files; readonly words: readonly string[] } | undefined {
  const placed: { readonly name: string; readonly text: string; readonly by: number }[] = []
  const words: string[] = []
  for (const [name, text] of Object.entries(files)) {
    const own = wordsOf(text)
    const pairs = placed.flatMap((other) => {
      const theirs = Map.groupBy(wordsOf(other.text), (word) => word.text)
      return own.flatMap((word) => (theirs.get(word.text) ?? []).map((their) => ({ word: word.text.trim(), by: other.by + their.at - word.at })))
    })
    const pair = pairs[Math.floor(next() * pairs.length)]
    if (pair !== undefined) words.push(pair.word)
    placed.push({ name, text, by: pair?.by ?? 0 })
  }
  if (words.length === 0) return undefined
  const least = Math.min(...placed.map(({ by }) => by))
  return { files: Object.fromEntries(placed.map(({ name, text, by }) => [name, moved(text, by - least + 5)])), words }
}

/** `use` moved so that its last `mark` ends where the first `mark` of `declared` ends, and once more by one character. */
export function met(declared: string, at: string, use: string, mark: string): readonly [declared: string, use: string, beside: string] {
  const [one, other] = [declared.indexOf(at) + at.length, use.lastIndexOf(mark) + mark.length]
  if (!declared.includes(at) || !use.includes(mark)) throw new Error(`no ${at} or no ${mark}`)
  const from = Math.max(one, other) + 5
  return [moved(declared, from - one), moved(use, from - other), moved(use, from - other + 1)]
}
