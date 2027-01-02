import type { Node, SourceFile } from "./tsapi.ts"
import { createScanner, nextWord, skipTrivia, SyntaxKind } from "./tsapi.ts"
import { hasContractTag } from "./documented-contracts.ts"

/* The comments of a file (T-P6-357). A text can hold `//@ requires x > 0` and `@ts-ignore` too, and only the syntax tree says what is a text. */

export interface Comments {
  /** Where a `//` comment begins. */
  readonly lines: ReadonlySet<number>
  /** Where a block comment begins, with its end. */
  readonly blocks: ReadonlyMap<number, number>
  /** The end of each comment that suppresses an error (`@ts-ignore`, `@ts-expect-error`). */
  readonly suppressions: readonly number[]
  /** The `@` of each of them. */
  readonly marks: readonly number[]
}

/** The texts that the scanner takes for something else where no parser tells it: a string can be the value of a JSX attribute, in which `\` is
 * no escape. The end of a template without code in it, and of the first piece of one, it finds itself. */
const TEXTS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.StringLiteral, SyntaxKind.TemplateMiddle, SyntaxKind.TemplateTail, SyntaxKind.RegularExpressionLiteral, SyntaxKind.JsxText,
])

/** What a comment that suppresses an error begins with, or the last line of a block comment. That is the rule of the checker; the scanner of
 * TypeScript's client does not know `//// @ts-ignore`. */
const LINE_SUPPRESSES = /^\/\/+[ \t]*@ts-(?:ignore|expect-error)/
const BLOCK_SUPPRESSES = /^[ \t]*[/*]*[ \t]*@ts-(?:ignore|expect-error)/

/** The comments of `file`. Outside of its texts every token is read as the parser reads it, so TypeScript's scanner finds them. */
export function commentsOf(file: SourceFile): Comments {
  const { text } = file
  const lines = new Set<number>()
  const blocks = new Map<number, number>()
  const suppressions: number[] = []
  const marks: number[] = []
  if (!/\/[/*]@|@ts-/.test(text) && !hasContractTag(text)) return { lines, blocks, suppressions, marks }
  const read = (from: number, to: number): void => {
    const scanner = createScanner(false, file.languageVariant, text, from, to - from)
    for (let token = nextWord(scanner); token !== SyntaxKind.EndOfFile; token = nextWord(scanner)) {
      const isLine = token === SyntaxKind.SingleLineCommentTrivia
      if (!isLine && token !== SyntaxKind.MultiLineCommentTrivia) continue
      if (isLine) lines.add(scanner.getTokenStart())
      else blocks.set(scanner.getTokenStart(), scanner.getTokenEnd())
      const last = scanner.getTokenText().split(/[\n\r\u2028\u2029]/).at(-1)!
      if ((isLine ? LINE_SUPPRESSES : BLOCK_SUPPRESSES).test(last)) {
        suppressions.push(scanner.getTokenEnd())
        // No `@` stands before the one that both expressions ask for.
        marks.push(scanner.getTokenEnd() - last.length + last.indexOf("@"))
      }
    }
  }
  let at = 0
  file.forEachChild(function visit(node: Node): void {
    if (!TEXTS.has(node.kind)) return void node.forEachChild(visit)
    // The space around a JSX text belongs to it. Before any other text there can be a comment.
    read(at, node.kind === SyntaxKind.JsxText ? node.pos : skipTrivia(text, node.pos))
    at = node.end
  })
  read(at, text.length)
  return { lines, blocks, suppressions, marks }
}

/** The text of `file` where no comment suppresses an error, with every place as it was; `undefined` when none does. */
export function withoutSuppressions(file: SourceFile): string | undefined {
  const { marks } = commentsOf(file)
  if (marks.length === 0) return undefined
  const starts = [0, ...marks.map((at) => at + 1)]
  return starts.map((from, index) => file.text.slice(from, marks[index] ?? file.text.length)).join(" ")
}
