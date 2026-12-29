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
  /** The word is declared here. */
  readonly isDeclared: boolean
}
const DECLARES = /(?<![\w$.])(?:const|let|var|function|class|interface|type|enum)$/
const wordsOf = (text: string): readonly Word[] =>
  [...text.matchAll(/\s*[A-Za-z_$][\w$]*/g)].map((found) => ({ text: found[0], at: found.index, isDeclared: DECLARES.test(text.slice(Math.max(0, found.index - 12), found.index)) }))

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
export function apart(files: Files, start = 5): Files {
  let end = start
  return Object.fromEntries(Object.entries(files).map(([name, text]) => {
    const from = moved(text, end)
    end = from.length + 5
    return [name, from]
  }))
}

/** The files at positions where a word that one of them declares, and a use of that word in another, stand at one place. */
export interface Meeting {
  readonly word: string
  readonly at: string
  readonly files: () => Files
}

/** Every meeting of a declaration and a use in two of the files. The other files stand where no position is one of these two. */
export function meetings(files: Files): readonly Meeting[] {
  const words = Object.entries(files).map(([name, text]) => ({ name, text, words: wordsOf(text) }))
  return words.flatMap((one) => words.filter((other) => other !== one).flatMap((other) => {
    const uses = Map.groupBy(other.words.filter((word) => !word.isDeclared), (word) => word.text)
    return one.words.filter((word) => word.isDeclared).flatMap((declared) => (uses.get(declared.text) ?? []).map((use): Meeting => ({
      word: declared.text.trim(),
      at: `${one.name}:${declared.at} and ${other.name}:${use.at}`,
      files: () => {
        const from = Math.max(declared.at, use.at) + 5
        const [here, there] = [moved(one.text, from - declared.at), moved(other.text, from - use.at)]
        const end = Math.max(here.length, there.length) + 5
        const others = Object.fromEntries(Object.entries(files).filter(([name]) => name !== one.name && name !== other.name))
        return { ...apart(others, end), [one.name]: here, [other.name]: there }
      },
    })))
  }))
}

/** `use` moved so that its last `mark` ends where the first `mark` of `declared` ends, and once more by one character. */
export function met(declared: string, at: string, use: string, mark: string): readonly [declared: string, use: string, beside: string] {
  const [one, other] = [declared.indexOf(at) + at.length, use.lastIndexOf(mark) + mark.length]
  if (!declared.includes(at) || !use.includes(mark)) throw new Error(`no ${at} or no ${mark}`)
  const from = Math.max(one, other) + 5
  return [moved(declared, from - one), moved(use, from - other), moved(use, from - other + 1)]
}
