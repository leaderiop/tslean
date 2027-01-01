import type { SourceSpan } from "@ts-lean/tsir"

import { SyntaxKind } from "../tsapi.ts"
import type { Node, SourceFile } from "../tsapi.ts"

/** Questions about the shape of the code around a node, asked of no checker. */

/** Whether an assignment, a destructuring pattern or the head of a `for` loop stores into `node` (T-P6-174): the left side of
 * an assignment operator, an element of a pattern (with or without a default, at any depth), a `for-of` or `for-in` head,
 * each also in parentheses or under a type assertion. A literal is a pattern when it is itself such a target. */
export function isAssignmentTarget(node: Node): boolean {
  const parent = node.parent
  if (parent === undefined) return false
  switch (parent.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.AsExpression:
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.TypeAssertionExpression:
    case SyntaxKind.NonNullExpression:
    case SyntaxKind.ArrayLiteralExpression:
    case SyntaxKind.ObjectLiteralExpression:
    case SyntaxKind.SpreadElement:
    case SyntaxKind.SpreadAssignment:
    case SyntaxKind.PropertyAssignment: // its value: a computed name is a node of its own
      return isAssignmentTarget(parent)
    case SyntaxKind.BinaryExpression: {
      const view = parent as unknown as { readonly left: Node; readonly operatorToken: Node }
      const op = view.operatorToken.kind
      return op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment && same(view.left, node)
    }
    case SyntaxKind.ForOfStatement:
    case SyntaxKind.ForInStatement:
      return same((parent as unknown as { readonly initializer: Node }).initializer, node)
    default:
      return false
  }
}

export function children(node: Node): Node[] {
  const out: Node[] = []
  node.forEachChild((child) => {
    if (child != null) out.push(child)
  })
  return out
}

export function strip(node: Node): Node {
  let at = node
  for (;;) {
    const inner = (at as unknown as { readonly expression?: Node }).expression
    if (
      inner !== undefined &&
      (at.kind === SyntaxKind.ParenthesizedExpression ||
        at.kind === SyntaxKind.AsExpression ||
        at.kind === SyntaxKind.SatisfiesExpression ||
        at.kind === SyntaxKind.TypeAssertionExpression ||
        at.kind === SyntaxKind.NonNullExpression)
    ) {
      at = inner
      continue
    }
    return at
  }
}

export function isFunctionLike(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.FunctionDeclaration:
    case SyntaxKind.FunctionExpression:
    case SyntaxKind.ArrowFunction:
    case SyntaxKind.MethodDeclaration:
    case SyntaxKind.Constructor:
    case SyntaxKind.GetAccessor:
    case SyntaxKind.SetAccessor:
    case SyntaxKind.ClassStaticBlockDeclaration:
      return true
    default:
      return false
  }
}

/** What a node says of its place. */
type Placed = Pick<Node, "pos" | "end" | "getSourceFile">

/** Whether two nodes stand in one file. Two files can have the same length, so a file is not known by its place. */
export function sameFile(a: Placed, b: Placed): boolean {
  const [one, other] = [a.getSourceFile() as SourceFile, b.getSourceFile() as SourceFile]
  return one === other || one.fileName === other.fileName
}

/** Whether these are one node: the file counts, because two files can have a node of one kind at one place (T-P6-660). No code of the
 * front end compares the places of two nodes itself (`same-node-guard.test.ts`). */
export function same(a: Node | undefined, b: Node | undefined): boolean {
  return a !== undefined && b !== undefined && a.kind === b.kind && a.pos === b.pos && a.end === b.end && sameFile(a, b)
}

/** Whether nothing of `whole` stands before `part`, which is in it: `a` of `a.b + 1`, not `b`. */
export const standsFirst = (part: Node, whole: Node): boolean => part.getStart() === whole.getStart() && sameFile(part, whole)

/** The place of a node as the key of a map or a set, with its file. */
export const placeOf = (node: Node): string => `${(node.getSourceFile() as SourceFile).fileName}:${node.pos}:${node.end}`

/** Whether `inner` is `outer` or stands in it. */
export function within(inner: Placed, outer: Placed): boolean {
  return inner.pos >= outer.pos && inner.end <= outer.end && sameFile(inner, outer)
}

/** How many of `items` do not begin behind `at`: they are in the order of their places, so it is asked by halves. */
export function begunBy<T>(items: readonly T[], posOf: (item: T) => number, at: number): number {
  let [from, to] = [0, items.length]
  while (from < to) {
    const middle = (from + to) >>> 1
    if (posOf(items[middle] as T) <= at) from = middle + 1
    else to = middle
  }
  return from
}

/** Whether `a` begins above `b`, in the same file. */
export function startsAbove(a: Placed, b: Placed): boolean {
  return a.pos < b.pos && sameFile(a, b)
}

/** `within` for the places that a report names. */
export function spanWithin(inner: Pick<SourceSpan, "file" | "start" | "end">, outer: Pick<SourceSpan, "file" | "start" | "end">): boolean {
  return inner.file === outer.file && inner.start >= outer.start && inner.end <= outer.end
}

type Range = Pick<SourceSpan, "start" | "end">

/** Asks whether one of `ranges`, all of one file, stands in a place. */
export function hasOneIn(ranges: readonly Range[]): (place: Range) => boolean {
  const sorted = [...ranges].sort((a, b) => a.start - b.start)
  // The least end of each and of all that begin behind it.
  const ends = sorted.map(({ end }) => end)
  for (let i = ends.length - 2; i >= 0; i -= 1) ends[i] = Math.min(ends[i]!, ends[i + 1]!)
  return (place) => (ends[begunBy(sorted, ({ start }) => start, place.start - 1)] ?? Infinity) <= place.end
}

/** Asks for those of `ranges`, all of one file and in any order, that a place stands in, as they are listed. */
export function allAround<R extends Range>(ranges: readonly R[]): (place: Range) => readonly R[] {
  const sorted = ranges.map((range, at) => ({ range, at })).sort((a, b) => a.range.start - b.range.start)
  // The greatest end of each and of all that begin before it: where it is too small, none of them goes round the place.
  const ends: number[] = []
  for (const { range } of sorted) ends.push(Math.max(range.end, ends.at(-1) ?? 0))
  return (place) => {
    const found: (typeof sorted)[number][] = []
    for (let i = begunBy(sorted, ({ range }) => range.start, place.start) - 1; i >= 0 && ends[i]! >= place.end; i -= 1) if (place.end <= sorted[i]!.range.end) found.push(sorted[i]!)
    return found.sort((a, b) => a.at - b.at).map(({ range }) => range)
  }
}

/** Asks for those of `items` whose node is a given one or has it inside, as they are listed. They are nodes of one file, in any order: in JavaScript
 * the parser puts what it makes of a `@typedef`, an `@overload` or an `@import` before the statement whose comment it stands in, and that one
 * goes round it. A search through all of them for each name costs the square of the file. */
export function holdersIn<T>(items: readonly T[], nodeOf: (item: T) => Placed): (inner: Placed) => readonly T[] {
  const [first] = items
  if (first === undefined) return () => []
  const find = allAround(items.map((item) => ({ start: nodeOf(item).pos, end: nodeOf(item).end, item })))
  return (inner) => (sameFile(inner, nodeOf(first)) ? find({ start: inner.pos, end: inner.end }).map(({ item }) => item) : [])
}

export function textOf(node: Node | undefined): string | undefined {
  return node === undefined ? undefined : (node as unknown as { readonly text?: string }).text
}

/** An access that a plain assignment or a destructuring stores into: nothing is read there. */
export function storedInto(access: Node): boolean {
  let at = access
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  if (parent?.kind === SyntaxKind.BinaryExpression && same((parent as unknown as { readonly left: Node }).left, at)) return (parent as unknown as { readonly operatorToken: Node }).operatorToken.kind === SyntaxKind.EqualsToken
  return isAssignmentTarget(at)
}

/** The name a declaration, a property or a member access gives, which is no use of a value. */
export function isDeclaredName(identifier: Node): boolean {
  const parent = identifier.parent as unknown as (Node & { readonly name?: Node; readonly propertyName?: Node }) | undefined
  if (parent === undefined) return false
  return same(parent.name, identifier) || same(parent.propertyName, identifier)
}

export function isWrapper(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.ParenthesizedExpression:
    case SyntaxKind.AsExpression:
    case SyntaxKind.SatisfiesExpression:
    case SyntaxKind.TypeAssertionExpression:
    case SyntaxKind.NonNullExpression:
      return true
    default:
      return false
  }
}

/** Through parentheses and assertions. */
export function outermost(node: Node): Node {
  let at = node
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  return at
}

/** A member access that is called. */
export function isCalled(access: Node): boolean {
  const at = outermost(access)
  return at.parent?.kind === SyntaxKind.CallExpression && same((at.parent as unknown as { readonly expression: Node }).expression, at)
}

/** The operators that make a number, a text or a truth value of what stands beside them. `instanceof` is none: a class can say what it does
 * with the value (`Symbol.hasInstance`). */
const KEEPS_ITS_OPERANDS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken,
  SyntaxKind.LessThanLessThanToken, SyntaxKind.GreaterThanGreaterThanToken, SyntaxKind.GreaterThanGreaterThanGreaterThanToken, SyntaxKind.AmpersandToken, SyntaxKind.BarToken, SyntaxKind.CaretToken,
  SyntaxKind.PlusEqualsToken, SyntaxKind.MinusEqualsToken, SyntaxKind.AsteriskEqualsToken, SyntaxKind.AsteriskAsteriskEqualsToken, SyntaxKind.SlashEqualsToken, SyntaxKind.PercentEqualsToken,
  SyntaxKind.LessThanLessThanEqualsToken, SyntaxKind.GreaterThanGreaterThanEqualsToken, SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken, SyntaxKind.AmpersandEqualsToken, SyntaxKind.BarEqualsToken, SyntaxKind.CaretEqualsToken,
  SyntaxKind.EqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken,
  SyntaxKind.LessThanToken, SyntaxKind.LessThanEqualsToken, SyntaxKind.GreaterThanToken, SyntaxKind.GreaterThanEqualsToken, SyntaxKind.InKeyword,
])

const GIVES_ITS_OPERAND: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.CommaToken])
const STORES_IT_TOO: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.BarBarEqualsToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.QuestionQuestionEqualsToken])

/** `access` is stored into, and what is stored can be a function: not where the source writes a number, a text or a test (`o.n = 0`, `o.n += 1`). */
export function takesAFunction(access: Node): boolean {
  if (!isAssignmentTarget(access)) return false
  const store = outermost(access).parent as unknown as Node & { readonly operatorToken: Node; readonly right: Node }
  // In a pattern the right side is only the default: `[o.m = 0] = [f]` stores `f`.
  if (store.kind !== SyntaxKind.BinaryExpression || isAssignmentTarget(store)) return true
  if (KEEPS_ITS_OPERANDS.has(store.operatorToken.kind)) return false
  const value = strip(store.right)
  return !(value.kind === SyntaxKind.BinaryExpression ? KEEPS_ITS_OPERANDS.has((value as unknown as { readonly operatorToken: Node }).operatorToken.kind) : NO_FUNCTIONS.has(value.kind))
}
const NO_FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.NumericLiteral, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateExpression, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.PrefixUnaryExpression,
])

/** The functions that run the one they are called on. */
export const CALLERS: ReadonlySet<string | undefined> = new Set(["call", "apply", "bind"])
/** `o.f.call(p)` runs `f` on another object, and so can a member under a key. Any other member of a function does not give it. */
export const runsIt = (access: Node): boolean => {
  const name = access.kind === SyntaxKind.ElementAccessExpression ? undefined : textOf((access as unknown as { readonly name: Node }).name)
  return name === undefined || CALLERS.has(name) || name === "valueOf"
}

/** The value of `expression` can be a function that is called on another object. Every place hands it on but those listed here, which are
 * known to keep it: it goes into an operator or a test, or only a member of it is read (`call`, `apply` and `bind` are judged by name).
 * `givesItself`: the member that `access` reads can give back what it is read out of, as `valueOf` does. That takes the names a key can be. */
export function handedOn(expression: Node, givesItself: (access: Node) => boolean): boolean {
  let at = expression
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  const view = parent as unknown as { readonly operatorToken?: Node; readonly condition?: Node }
  switch (parent?.kind) {
    case SyntaxKind.PropertyAccessExpression:
    case SyntaxKind.ElementAccessExpression:
      // As the key of another access it is a string or a number.
      return same((parent as unknown as { readonly expression: Node }).expression, at) && givesItself(parent!)
    case SyntaxKind.PrefixUnaryExpression:
    case SyntaxKind.PostfixUnaryExpression:
    case SyntaxKind.TypeOfExpression:
    case SyntaxKind.VoidExpression:
    case SyntaxKind.DeleteExpression:
    case SyntaxKind.ExpressionStatement:
    case SyntaxKind.IfStatement:
    case SyntaxKind.WhileStatement:
    case SyntaxKind.DoStatement:
    case SyntaxKind.SwitchStatement:
      return false
    case SyntaxKind.TemplateSpan:
      // The function before the text gets the values.
      return parent!.parent?.parent?.kind === SyntaxKind.TaggedTemplateExpression
    case SyntaxKind.ConditionalExpression:
      return !same(view.condition!, at) && handedOn(parent!, givesItself)
    case SyntaxKind.BinaryExpression: {
      const op = view.operatorToken!.kind
      const left = same((parent as unknown as { readonly left: Node }).left, at)
      // (What is stored into by `=` is no read, and is not asked: `storedInto`.)
      if (KEEPS_ITS_OPERANDS.has(op) || (left && (op === SyntaxKind.EqualsToken || op === SyntaxKind.CommaToken))) return false
      // `v ?? w` is `v` itself, and goes where the whole goes; `x ??= v` stores it.
      return GIVES_ITS_OPERAND.has(op) || (left && STORES_IT_TOO.has(op)) ? handedOn(parent!, givesItself) : true
    }
    default:
      return parent !== undefined
  }
}

export function modifiersOf(node: Node): readonly Node[] {
  return (node as unknown as { readonly modifiers?: readonly Node[] }).modifiers ?? []
}

export function hasModifier(node: Node, kind: SyntaxKind): boolean {
  return modifiersOf(node).some((m) => m.kind === kind)
}

/** A file whose top-level names are its own: it imports or exports. */
export function isModule(file: SourceFile): boolean {
  let known = MODULES.get(file)
  if (known === undefined) MODULES.set(file, (known = children(file).some((s) => s.kind === SyntaxKind.ImportDeclaration || s.kind === SyntaxKind.ExportDeclaration || s.kind === SyntaxKind.ExportAssignment || hasModifier(s, SyntaxKind.ExportKeyword))))
  return known
}
/** It is asked for each declaration, and the answer goes through all statements of the file. */
const MODULES = new WeakMap<SourceFile, boolean>()
