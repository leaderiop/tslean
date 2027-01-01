import { isShared, namedOnce, ONE_NODE, writtenOf } from "@ts-lean/tsir"
import type { TsirType, Written } from "@ts-lean/tsir"

/** How the term of a tree of parts is written (a codec, an encoder or a decoder of JSON). */
export interface PartTerms<P> {
  /** The term of a part, from the terms of its parts. */
  readonly term: (part: P, inner: (part: P) => string) => string
  /** The type of a part that may have a name; `undefined` for any other: it grows by a word a level, and no more. */
  readonly typeOf: (part: P) => TsirType | undefined
  /** The next name. */
  readonly name: () => string
  /** What a name says of its type, `: T` or nothing; `texts` are all the terms. */
  readonly annotation: (type: TsirType, texts: readonly string[]) => string
}

/** The term of `root`. A part that is large and repeats a part (T-P6-382, the measure of `@ts-lean/tsir` shared-types.ts) is bound by a `let` before
 * its first use, so the text does not double with each level of a type whose parts are the same type. A `let` and not a definition: every
 * declaration spells the terms it needs, and a tuple belongs to none. A smaller part is written again at each place, with binders of its own. */
export function termOnce<P extends object>(root: P, { term, typeOf, name, annotation }: PartTerms<P>): string {
  const known = new Map<P, string>()
  /** What tells a part from others: its first term. Written again it may have other binders. */
  const keys = new Map<P, string>()
  const named = new Map<string, string>()
  const bound: { readonly name: string; readonly type: TsirType; readonly text: string }[] = []
  const of = (part: P): { readonly text: string; readonly written: Written } => {
    const before = known.get(part)
    if (before !== undefined) return { text: before, written: namedOnce(before) }
    const inner: Written[] = []
    const text = term(part, (next) => {
      const { text, written } = of(next)
      inner.push(written)
      return text
    })
    const key = keys.get(part) ?? text
    keys.set(part, key)
    const written = inner.length === 0 ? ONE_NODE : writtenOf(key, inner)
    const type = part === root || !isShared(written) ? undefined : typeOf(part)
    if (type === undefined) return { text, written }
    let its = named.get(key)
    if (its === undefined) {
      named.set(key, (its = name()))
      bound.push({ name: its, type, text })
    }
    known.set(part, its)
    return { text: its, written: namedOnce(its) }
  }
  const { text } = of(root)
  if (bound.length === 0) return text
  const texts = [...bound.map((part) => part.text), text]
  return `(${bound.map((part) => `let ${part.name}${annotation(part.type, texts)} := ${part.text}; `).join("")}${text})`
}
