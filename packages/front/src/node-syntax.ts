import { pushAll } from "@ts-lean/tsir"

import { fieldsDefined } from "./compiler-options.ts"
import { hasValue } from "./declared-twice.ts"
import { exactLiteralText } from "./literal-text.ts"
import { begunBy, hasModifier, isDeclaredName, isFunctionLike, isWrapper, same, standsFirst, textOf } from "./lower/syntax-shape.ts"
import type { Node, SourceFile } from "./tsapi.ts"
import { SyntaxKind, bindingKind, isTypeNode } from "./tsapi.ts"

/**
 * Syntax that TypeScript takes without an error, that the compiler writes as it stands, and that Node does not read (T-P6-821). Node loads
 * nothing of a file with it, so no result about the file is about a program.
 *
 * What runs is what the compiler makes of the source, as for an enum: a form that it rewrites for the target of the project is not here. Each form
 * was run in Node 22.23 and 26.13; one that either does not read is here. An error of TypeScript that a comment silences is TSL-E013.
 */
export interface UnreadSyntax {
  readonly node: Node
  readonly what: string
  readonly hint: string
  /** Node 22, which ts-lean supports, does not read it, and Node 26 does. */
  readonly old?: true
  /** Node reads it, as another program than the source. */
  readonly isOther?: true
}

type Options = { readonly target?: number; readonly experimentalDecorators?: boolean; readonly removeComments?: boolean; readonly verbatimModuleSyntax?: boolean }

/** How the file runs. */
interface Runs {
  /** Node reads the file, or what the compiler makes of it, as an ES module. */
  readonly isEsModule: boolean
  /** The compiler keeps an import that nothing uses. */
  readonly keepsImports: boolean
}

interface Form extends Omit<UnreadSyntax, "node"> {
  /** The text that every use of the form holds. */
  readonly text: RegExp
  readonly is: (node: Node, file: Runs, options: Options) => boolean
  /** The compiler leaves the form in the JavaScript. */
  readonly stays: (options: Options) => boolean
}

const IMPORT_OR_EXPORT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportClause, SyntaxKind.ImportSpecifier, SyntaxKind.ExportDeclaration, SyntaxKind.ExportSpecifier])

/** Whether nothing of `node` is left when the types are dropped. */
export function isErased(node: Node): boolean {
  // What a class extends is a value, and a type node for the API.
  if ((isTypeNode(node) && node.kind !== SyntaxKind.ExpressionWithTypeArguments) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration || hasModifier(node, SyntaxKind.DeclareKeyword)) return true
  if (isFunctionLike(node)) return (node as Node & { readonly body?: Node }).body === undefined
  if (node.kind === SyntaxKind.HeritageClause) return (node as Node & { readonly token: SyntaxKind }).token === SyntaxKind.ImplementsKeyword
  // Asked of these alone: the API reads another flag of an object or a `new.target` under the same name.
  return IMPORT_OR_EXPORT.has(node.kind) && (node as Node & { readonly isTypeOnly?: boolean }).isTypeOnly === true
}

const phaseOf = (node: Node): SyntaxKind | undefined => (node.kind === SyntaxKind.ImportClause ? (node as Node & { readonly phaseModifier?: SyntaxKind }).phaseModifier : undefined)
/** `import.defer`, `import.source`. */
const isMetaProperty = (node: Node, name: string): boolean => node.kind === SyntaxKind.MetaProperty && textOf((node as Node & { readonly name: Node }).name) === name
const always = (): boolean => true
// ScriptTarget.ESNext is 99. Without a target TypeScript 7 takes ES2025.
const isNewest = ({ target }: Options): boolean => target === 99
const LOWER_TARGET = "Set target to es2025 or lower, for which the compiler rewrites it."

const DECORATED: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.ClassDeclaration, SyntaxKind.ClassExpression, SyntaxKind.MethodDeclaration, SyntaxKind.PropertyDeclaration, SyntaxKind.GetAccessor, SyntaxKind.SetAccessor,
])

/** The name that a declaration gives to something in the JavaScript. */
function boundName(node: Node): string | undefined {
  if (!BINDS.has(node.kind) || (node.kind === SyntaxKind.ModuleDeclaration && !hasValue((node as Node & { readonly body?: Node }).body))) return undefined
  // `export const`, `export const { … }` and `export import` in a namespace give its object a property.
  let whole = node
  while (whole.kind === SyntaxKind.BindingElement) whole = whole.parent.parent
  const statement = whole.kind === SyntaxKind.VariableDeclaration ? whole.parent.parent : whole
  if (IN_OBJECT.has(statement.kind) && statement.parent.kind === SyntaxKind.ModuleBlock && hasModifier(statement, SyntaxKind.ExportKeyword)) return undefined
  const { name } = node as Node & { readonly name?: Node }
  return name?.kind === SyntaxKind.Identifier ? textOf(name) : undefined
}
const CLASSES: readonly SyntaxKind[] = [SyntaxKind.ClassDeclaration, SyntaxKind.ClassExpression]
const OBJECTS: readonly SyntaxKind[] = [...CLASSES, SyntaxKind.EnumDeclaration, SyntaxKind.ModuleDeclaration, SyntaxKind.ImportEqualsDeclaration]
const IMPORTS: readonly SyntaxKind[] = [SyntaxKind.ImportClause, SyntaxKind.ImportSpecifier, SyntaxKind.NamespaceImport]
const BINDS: ReadonlySet<SyntaxKind> = new Set([
  ...OBJECTS, ...IMPORTS, SyntaxKind.Parameter, SyntaxKind.VariableDeclaration, SyntaxKind.BindingElement, SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression,
])
/** What strict code cannot bind, and the code of a class, of an ES module and of `strict` is strict. */
const OF_STRICT_CODE: ReadonlySet<string> = new Set(["eval", "arguments"])
const EXPORT_NAMES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ExportSpecifier, SyntaxKind.ImportSpecifier, SyntaxKind.NamespaceExport])
const IN_OBJECT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.VariableStatement, SyntaxKind.ImportEqualsDeclaration])
/** What has one statement for its body. TypeScript reports a declaration after a label itself (TS1344). */
const BODIES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.IfStatement, SyntaxKind.WhileStatement, SyntaxKind.DoStatement, SyntaxKind.ForStatement, SyntaxKind.ForInStatement, SyntaxKind.ForOfStatement,
])

/** Whether the JavaScript of `file` names `name`. Without that the compiler drops the import of it. */
function isUsed(name: string, file: SourceFile): boolean {
  return firstOf(file, /\b(?:eval|arguments)\b|\\u/, (node) => {
    if (node.kind !== SyntaxKind.Identifier || textOf(node) !== name) return false
    const { parent } = node
    if (parent.kind === SyntaxKind.ShorthandPropertyAssignment) return true
    if (same((parent as Node & { readonly label?: Node }).label, node)) return false
    if (parent.kind !== SyntaxKind.ExportSpecifier) return !isDeclaredName(node)
    const { propertyName, name: exported } = parent as Node & { readonly propertyName?: Node; readonly name: Node }
    return same(propertyName ?? exported, node) && (parent.parent.parent as Node & { readonly moduleSpecifier?: Node }).moduleSpecifier === undefined
  }) !== undefined
}

type Holder = Node & { readonly expression: Node }
type ArrayLike = Node & { readonly elements: readonly Node[] }
type ObjectLike = Node & { readonly properties: readonly Node[] }

/** No comma follows the rest of a pattern. That the rest is the last one is TS2462. */
function isRestLast(pattern: Node): boolean {
  const list = pattern.kind === SyntaxKind.ObjectLiteralExpression ? (pattern as ObjectLike).properties : (pattern as ArrayLike).elements
  const last = list[list.length - 1]
  return last === undefined || !isRest(last) || !/^(?:\s|\/\/.*|\/\*[^]*?\*\/)*,/.test((pattern.getSourceFile() as SourceFile).text.slice(last.end, pattern.end))
}
const isRest = (node: Node): boolean => node.kind === SyntaxKind.SpreadElement || node.kind === SyntaxKind.SpreadAssignment || (node.kind === SyntaxKind.BindingElement && (node as Node & { readonly dotDotDotToken?: Node }).dotDotDotToken !== undefined)
const PATTERNS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ArrayBindingPattern, SyntaxKind.ObjectBindingPattern])

/** The compiler drops the parentheses that stand directly around an assertion with it. */
function staysInJavaScript(wrapper: Node): boolean {
  if (wrapper.kind !== SyntaxKind.ParenthesizedExpression) return false
  let inside = wrapper
  while (inside.kind === SyntaxKind.ParenthesizedExpression) inside = (inside as Holder).expression
  return !isWrapper(inside) || inside.kind === SyntaxKind.NonNullExpression
}

/** What is left of an expression when the types are gone. */
function withoutTypes(node: Node): { readonly node: Node; readonly isInParentheses: boolean } {
  let isInParentheses = false
  for (; isDropped(node); node = (node as Holder).expression) isInParentheses ||= staysInJavaScript(node)
  return { node, isInParentheses }
}
/** What only TypeScript has around an expression, and parentheses. `x<T>` is one such, and the API has it under the kind of a type. */
const isDropped = (node: Node): boolean => isWrapper(node) || node.kind === SyntaxKind.ExpressionWithTypeArguments

const signOf = (node: Node): SyntaxKind | undefined => (node.kind === SyntaxKind.PrefixUnaryExpression ? (node as Node & { readonly operator: SyntaxKind }).operator : undefined)
/** `-(-x as T)` is `--x` in the JavaScript. */
function isSignBeforeSign(node: Node, { removeComments }: Options): boolean {
  const sign = signOf(node)
  if (sign !== SyntaxKind.MinusToken && sign !== SyntaxKind.PlusToken) return false
  const { operand } = node as Node & { readonly operand: Node }
  const { node: signed, isInParentheses } = withoutTypes(operand)
  if (isInParentheses || same(signed, operand)) return false
  const inner = signOf(signed)
  // A comment between the two stays there and keeps them apart.
  const between = (node.getSourceFile() as SourceFile).text.slice(node.getStart() + 1, operand.getStart()) + (commentsBefore(operand) ?? "//")
  if (removeComments !== true && /\/[/*]/.test(between)) return false
  return inner === sign || inner === (sign === SyntaxKind.MinusToken ? SyntaxKind.MinusMinusToken : SyntaxKind.PlusPlusToken)
}

/** The comments that the compiler leaves in place of what it drops before the first token of `node`, `undefined` where it keeps the parentheses for them. */
function commentsBefore(node: Node): string | undefined {
  const { text } = node.getSourceFile() as SourceFile
  let comments = ""
  for (; isDropped(node) && !staysInJavaScript(node); node = (node as Holder).expression) {
    const { type, expression } = node as Holder & { readonly type?: Node }
    if (node.kind !== SyntaxKind.ParenthesizedExpression && node.kind !== SyntaxKind.TypeAssertionExpression) continue
    const between = text.slice(type?.end ?? node.getStart() + 1, expression.getStart())
    if (hasLineComment(between)) return undefined
    comments += between
  }
  return comments
}

/** What is between two tokens has a comment of several lines, or one with `//`. */
const OF_LINES = /\/\*(?:(?!\*\/)[^\n\r\u2028\u2029])*[\n\r\u2028\u2029]/
const hasLineComment = (between: string): boolean => between.replace(/\/\*[^]*?\*\//g, "").includes("//")

/** A comment of several lines that stands first in parentheses which the compiler drops. `return`, `yield` and `throw` take nothing from the line after it. */
function startsOnNextLine(expression: Node): boolean {
  for (let at = expression; ; ) {
    const comments = commentsBefore(at)
    if (comments === undefined) return false
    if (OF_LINES.test(comments)) return true
    const { node, isInParentheses } = withoutTypes(at)
    const first: Node | undefined = isInParentheses ? undefined : node.forEachChild((child) => child)
    if (first === undefined || !standsFirst(first, node)) return false
    // Before a `.` or a call the compiler gives most of them parentheses of its own, and a chain with `?.` where the next link has none.
    const inner = withoutTypes(first)
    const endsChain = isDropped(first) && isInOptionalChain(inner.node) && (node as Node & { readonly questionDotToken?: Node }).questionDotToken === undefined
    if (HOLDS_FIRST.has(node.kind) && !inner.isInParentheses && (endsChain || !STANDS_FIRST.has(inner.node.kind))) return false
    at = first
  }
}
const HOLDS_FIRST: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression, SyntaxKind.CallExpression, SyntaxKind.TaggedTemplateExpression])
const STANDS_FIRST: ReadonlySet<SyntaxKind> = new Set([
  ...HOLDS_FIRST, SyntaxKind.Identifier, SyntaxKind.ThisKeyword, SyntaxKind.SuperKeyword, SyntaxKind.NullKeyword, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NumericLiteral,
  SyntaxKind.BigIntLiteral, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateExpression, SyntaxKind.RegularExpressionLiteral, SyntaxKind.ArrayLiteralExpression,
  SyntaxKind.ObjectLiteralExpression, SyntaxKind.FunctionExpression, SyntaxKind.ClassExpression, SyntaxKind.NewExpression, SyntaxKind.MetaProperty, SyntaxKind.NonNullExpression,
])
const ES2016 = 3
const ES2017 = 4
const ES2018 = 5
const ES2020 = 7
const ES2021 = 8
const ES2022 = 9
/** What stands behind a `return`, a `yield` or a `throw` of the JavaScript, which take nothing from the next line. For a target below ES2017 the compiler
 * writes a `yield` for an `await`. Below ES2018 it gives a call what an async generator gives. It writes a `return` for the body of an arrow function
 * as soon as the function needs a variable of the compiler, which any part of it can ask for, by the target: so that counts always. */
function behindAWordOfTheLine(node: Node, { target = Infinity }: Options): Node | undefined {
  const { expression, asteriskToken, body } = node as Node & { readonly expression?: Node; readonly asteriskToken?: Node; readonly body?: Node }
  switch (node.kind) {
    case SyntaxKind.ThrowStatement:
      return expression
    case SyntaxKind.ReturnStatement:
      return target < ES2018 && isInAsyncGenerator(node) ? undefined : expression
    case SyntaxKind.YieldExpression:
      return asteriskToken !== undefined || (target < ES2018 && isInAsyncGenerator(node)) ? undefined : expression
    case SyntaxKind.AwaitExpression:
      return target < ES2017 && !isInAsyncGenerator(node) ? expression : undefined
    case SyntaxKind.ArrowFunction:
      return body?.kind !== SyntaxKind.Block ? body : undefined
    default:
      return undefined
  }
}
function isInAsyncGenerator(node: Node): boolean {
  let at = node
  while (!belongsTo(at, at.parent) && at.parent.parent !== undefined) at = at.parent
  return isAsyncGenerator(at.parent)
}
const isAsyncGenerator = (node: Node): boolean => hasModifier(node, SyntaxKind.AsyncKeyword) && (node as Node & { readonly asteriskToken?: Node }).asteriskToken !== undefined

/** An `await` in the computed name of a method, which the compiler rewrites as if it stood in the method, and below es2017 one in what a class
 * outside of a function extends. An `accessor` becomes two methods. */
function isAwaitOfName(node: Node, { target = Infinity }: Options): boolean {
  if (node.kind !== SyntaxKind.AwaitExpression || target >= ES2018) return false
  const isMethod = (whole: Node): boolean => isFunctionLike(whole) || (whole.kind === SyntaxKind.PropertyDeclaration && hasModifier(whole, SyntaxKind.AccessorKeyword))
  let at = node
  while (at.parent !== undefined && !isMethod(at.parent)) at = at.parent
  if (at.parent === undefined) return target < ES2017 && isExtended(node)
  if (at.kind !== SyntaxKind.ComputedPropertyName || !same((at.parent as Node & { readonly name?: Node }).name, at)) return false
  const [isInner, isOuter] = [isAsyncGenerator(at.parent), isInAsyncGenerator(node)]
  if (!isInFunction(node)) return isInner || (target < ES2017 && isExtended(node))
  return target < ES2017 ? !(isInner && isOuter) : isInner !== isOuter
}
function isInFunction(node: Node): boolean {
  for (let at = node; at.parent !== undefined; at = at.parent) if (belongsTo(at, at.parent)) return true
  return false
}
function isExtended(node: Node): boolean {
  for (let at: Node | undefined = node; at !== undefined; at = at.parent) if (at.kind === SyntaxKind.HeritageClause) return true
  return false
}

/** Whether `part` runs in the function `whole`: the name of a method is computed around it. */
const belongsTo = (part: Node, whole: Node): boolean => isFunctionLike(whole) && part.kind !== SyntaxKind.Decorator && !(part.kind === SyntaxKind.ComputedPropertyName && same((whole as Node & { readonly name?: Node }).name, part))

/** A comment on a line of its own before the body of an arrow function without a block, or behind an `await`, a `delete` or a `class`. Where the compiler writes a
 * `return` or a `yield` there, or takes the `delete` away, the comment comes to stand behind such a word and ends its line, with no assertion anywhere. */
function isPushedToTheNextLine(node: Node, options: Options): boolean {
  const { target = Infinity } = options
  const { equalsGreaterThanToken, body, expression } = node as Node & { readonly equalsGreaterThanToken?: Node; readonly body?: Node; readonly expression?: Node }
  switch (node.kind) {
    case SyntaxKind.ArrowFunction:
      return body!.kind !== SyntaxKind.Block && hasCommentOnItsLine(equalsGreaterThanToken!.end, body!) && needsVariable(node, options)
    case SyntaxKind.AwaitExpression:
      return target < ES2017 && hasCommentOnItsLine(node.getStart(), expression!) && !isInAsyncGenerator(node)
    case SyntaxKind.DeleteExpression:
      return target < ES2020 && hasCommentOnItsLine(node.getStart(), expression!) && isInOptionalChain(withoutTypes(expression!).node)
    case SyntaxKind.ClassDeclaration:
    case SyntaxKind.ClassExpression: {
      // The compiler writes the name once more in the getter of a static `accessor`, with the comment before it.
      const { name } = node as Node & { readonly name?: Node }
      return name !== undefined && isOfAccessors(node) && /\/[/*]/.test((node.getSourceFile() as SourceFile).text.slice(name.pos, name.getStart()))
    }
    default:
      return false
  }
}
/** Between `start` and the first token of `value` there is one token at most, and comments. */
const hasCommentOnItsLine = (start: number, value: Node): boolean =>
  /[\n\r\u2028\u2029]\s*c/.test((value.getSourceFile() as SourceFile).text.slice(start, value.getStart()).replace(/\/\*[^]*?\*\/|\/\/[^\n\r\u2028\u2029]*/g, "c").trimEnd())

/** Whether the compiler can need a variable of its own in this function, for what it writes in another way for the target. */
function needsVariable(whole: Node, options: Options): boolean {
  const { target = Infinity } = options
  return whole.forEachChild((node): true | undefined => {
    if (isErased(node)) return undefined
    // A function in it has variables of its own; the name of a method is computed outside of it.
    if (isFunctionLike(node)) {
      const { name } = node as Node & { readonly name?: Node }
      return name?.kind === SyntaxKind.ComputedPropertyName && needsVariable(name, options) ? true : undefined
    }
    return target < writtenSince(node, options) || needsVariable(node, options) ? true : undefined
  }) === true
}
/** The first target for which the compiler leaves `node` as it is. */
function writtenSince(node: Node, options: Options): number {
  const { questionDotToken, operatorToken, dotDotDotToken } = node as Node & { readonly questionDotToken?: Node; readonly operatorToken?: Node; readonly dotDotDotToken?: Node }
  switch (node.kind) {
    case SyntaxKind.ClassExpression:
      return fieldsDefined(options) === false || isOfAccessors(node) ? Infinity : ES2022
    case SyntaxKind.SpreadAssignment:
      return ES2018
    case SyntaxKind.BindingElement:
      return dotDotDotToken === undefined ? 0 : ES2018
    case SyntaxKind.BinaryExpression:
      return WRITTEN_SINCE.get(operatorToken!.kind) ?? 0
    case SyntaxKind.PrivateIdentifier:
      return ES2022
    default:
      return CHAIN.has(node.kind) && questionDotToken !== undefined ? ES2020 : 0
  }
}
const WRITTEN_SINCE: ReadonlyMap<SyntaxKind, number> = new Map([
  [SyntaxKind.AsteriskAsteriskEqualsToken, ES2016], [SyntaxKind.QuestionQuestionToken, ES2020], [SyntaxKind.QuestionQuestionEqualsToken, ES2021], [SyntaxKind.BarBarEqualsToken, ES2021], [SyntaxKind.AmpersandAmpersandEqualsToken, ES2021],
])
const isOfAccessors = (node: Node): boolean => node.forEachChild((member) => hasModifier(member, SyntaxKind.AccessorKeyword) || undefined) === true

/** The comments that begin on the line of what they follow. The compiler drops a line break and what comes after it. */
const ENDS_THE_LINE = /^(?:[^\S\n\r\u2028\u2029]|\/\*(?:(?!\*\/)[^\n\r\u2028\u2029])*\*\/)*(?:\/\/|\/\*(?:(?!\*\/)[^\n\r\u2028\u2029])*[\n\r\u2028\u2029])/
/** Within something else that it drops, it leaves each comment on its line. */
const ENDS_A_LINE = /[\n\r\u2028\u2029][^]*\*\//

/** A comment that stands last in parentheses which the compiler drops, and ends its line. `++` and `--` belong to nothing on the line before them. */
function endsOnLineBefore(operand: Node): boolean {
  const { text } = operand.getSourceFile() as SourceFile
  for (let node = operand; isDropped(node) && !staysInJavaScript(node); node = (node as Holder).expression) {
    if (node.kind !== SyntaxKind.ParenthesizedExpression) continue
    const comments = text.slice((node as Holder).expression.end, node.end - 1)
    if (ENDS_THE_LINE.test(comments) || (!same(node, operand) && (ENDS_A_LINE.test(comments) || hasLineComment(comments)))) return true
  }
  return false
}

/** An `in` that loses its parentheses and then stands by itself in the first part of a `for`, which would be a `for … in`. */
function isBareIn(node: Node, { target = Infinity }: Options): boolean {
  if (node.kind !== SyntaxKind.BinaryExpression || (node as Binary).operatorToken.kind !== SyntaxKind.InKeyword) return false
  let at = node
  // The compiler writes `yield` for an `await`, with parentheses of its own beside all but these.
  let isYield = false
  for (;;) {
    const { parent } = at
    if (isWrapper(parent)) {
      if (staysInJavaScript(parent)) return false
    } else {
      switch (parent.kind) {
        case SyntaxKind.ForStatement:
          return same((parent as Node & { readonly initializer?: Node }).initializer, at)
        case SyntaxKind.VariableDeclaration:
        case SyntaxKind.VariableDeclarationList:
        case SyntaxKind.YieldExpression:
          break
        case SyntaxKind.AwaitExpression:
          if (target >= ES2017 || isInAsyncGenerator(parent)) return false
          isYield = true
          break
        case SyntaxKind.ArrowFunction:
          if (!same((parent as Node & { readonly body: Node }).body, at) || (target < ES2017 && hasModifier(parent, SyntaxKind.AsyncKeyword))) return false
          break
        case SyntaxKind.ConditionalExpression:
          if (same((parent as Node & { readonly whenTrue: Node }).whenTrue, at) || (isYield && same((parent as Node & { readonly condition: Node }).condition, at))) return false
          break
        case SyntaxKind.BinaryExpression: {
          // The compiler sets parentheses where the other operator binds more closely.
          const { left, operatorToken: { kind } } = parent as Binary
          if (CLOSER.has(kind) || (RELATIONS.has(kind) && !same(left, at)) || (isYield && !isAssignment(kind) && kind !== SyntaxKind.CommaToken)) return false
          break
        }
        default:
          return false
      }
    }
    at = parent
  }
}
const isAssignment = (kind: SyntaxKind): boolean => kind >= SyntaxKind.FirstAssignment && kind <= SyntaxKind.LastAssignment
const RELATIONS: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.LessThanToken, SyntaxKind.GreaterThanToken, SyntaxKind.LessThanEqualsToken, SyntaxKind.GreaterThanEqualsToken, SyntaxKind.InKeyword, SyntaxKind.InstanceOfKeyword,
])
const CLOSER: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.LessThanLessThanToken,
  SyntaxKind.GreaterThanGreaterThanToken, SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
])

/** `for (async of …)`, without `await`: JavaScript expects an arrow function there. TypeScript says it only outside an async function. */
function isAsyncOf(node: Node): boolean {
  if (node.kind !== SyntaxKind.ForOfStatement) return false
  const { initializer, awaitModifier } = node as Node & { readonly initializer: Node; readonly awaitModifier?: Node }
  const { node: written, isInParentheses } = withoutTypes(initializer)
  return awaitModifier === undefined && !isInParentheses && written.kind === SyntaxKind.Identifier && (written.getSourceFile() as SourceFile).text.slice(written.getStart(), written.end) === "async"
}

/** `("use strict" as T)` among the first statements of a function, where the compiler makes a directive of it. JavaScript takes none beside a default
 * value, a pattern or a rest among the parameters. */
function isStrictOfManyForms(node: Node): boolean {
  if (node.kind !== SyntaxKind.ExpressionStatement || !isText(node, /^.use strict.$/) || (node as Holder).expression.kind === SyntaxKind.StringLiteral) return false
  const of = node.parent.parent as (Node & { readonly parameters?: readonly Parameter[] }) | undefined
  const { statements } = node.parent as Node & { readonly statements?: readonly Node[] }
  if (statements === undefined || of === undefined || !isFunctionLike(of) || of.parameters!.every(({ name, initializer, dotDotDotToken }) => name.kind === SyntaxKind.Identifier && initializer === undefined && dotDotDotToken === undefined)) return false
  return statements.slice(0, statements.findIndex((each) => same(each, node))).every((each) => each.kind === SyntaxKind.ExpressionStatement && isText(each, /^/))
}
type Parameter = Node & { readonly name: Node; readonly initializer?: Node; readonly dotDotDotToken?: Node }
/** Whether a statement is a text that `is` takes, once the types are gone. */
function isText(statement: Node, is: RegExp): boolean {
  const { node, isInParentheses } = withoutTypes((statement as Holder).expression)
  return !isInParentheses && node.kind === SyntaxKind.StringLiteral && is.test((node.getSourceFile() as SourceFile).text.slice(node.getStart(), node.end))
}

/** `arguments` in a field or a static block of a class, where no function gives it. */
function isArgumentsOfClass(node: Node, options: Options): boolean {
  if (node.kind !== SyntaxKind.Identifier || textOf(node) !== "arguments" || (isDeclaredName(node) && node.parent.kind !== SyntaxKind.ShorthandPropertyAssignment)) return false
  for (let at = node; at.parent !== undefined; at = at.parent) {
    const { parent } = at
    // The compiler puts the decorators of a member into a static block.
    if (parent.kind === SyntaxKind.ClassStaticBlockDeclaration || (at.kind === SyntaxKind.Decorator && options.experimentalDecorators !== true && !isClass(parent))) return true
    if (parent.kind === SyntaxKind.PropertyDeclaration) {
      const { initializer, name } = parent as Node & { readonly initializer?: Node; readonly name: Node }
      // Without fields of its own the compiler sets a public one in the constructor, and the computed name of a field in a static block.
      const isMoved = fieldsDefined(options) === false
      if (same(initializer, at)) return !isMoved || name.kind === SyntaxKind.PrivateIdentifier || hasModifier(parent, SyntaxKind.StaticKeyword) || hasModifier(parent, SyntaxKind.AccessorKeyword)
      if (isMoved && same(name, at)) return true
    } else if (belongsTo(at, parent) && parent.kind !== SyntaxKind.ArrowFunction) return false
  }
  return false
}

/** An `await` or a `yield` that the compiler puts into a function of its own: a class with a decorator as a whole, an enum, a namespace. */
function isInMadeFunction(node: Node, { experimentalDecorators }: Options): boolean {
  if (node.kind !== SyntaxKind.AwaitExpression && node.kind !== SyntaxKind.YieldExpression && (node as Node & { readonly awaitModifier?: Node }).awaitModifier === undefined) return false
  for (let at = node; at.parent !== undefined && !belongsTo(at, at.parent); at = at.parent) {
    const { kind } = at.parent
    if (kind === SyntaxKind.ModuleDeclaration || kind === SyntaxKind.EnumDeclaration || (experimentalDecorators !== true && isClass(at.parent) && isDecorated(at.parent))) return true
  }
  return false
}
const isClass = (node: Node): boolean => node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression
const membersOf = (node: Node): readonly Node[] => (node as Node & { readonly members: readonly Node[] }).members
const hasCode = (member: Node): boolean => !isErased(member) && !hasModifier(member, SyntaxKind.AbstractKeyword)
const isDecorated = (node: Node): boolean => hasDecorator(node) || membersOf(node).some((member) => hasCode(member) && hasDecorator(member))

/** `export default class` without a name, with a member for which the compiler uses a name of its own. It writes that name where the class has a
 * decorator, and where no member has one only for a static field or a static block that it sets below the class. */
function isDefaultWithoutName(node: Node, options: Options): boolean {
  const { target = Infinity, experimentalDecorators } = options
  if (node.kind !== SyntaxKind.ClassDeclaration || (node as Node & { readonly name?: Node }).name !== undefined) return false
  const members = membersOf(node)
  // The older decorators can stand at a parameter and at a field without code, and take no private name.
  const isOlder = experimentalDecorators === true
  const atParameter = ({ parameters }: Node & { readonly parameters?: readonly Node[] }): boolean => isOlder && parameters?.some(hasDecorator) === true
  if (hasDecorator(node) || members.some((member) => member.kind === SyntaxKind.Constructor && atParameter(member))) return false
  const isPrivate = ({ name }: Node & { readonly name?: Node }): boolean => name?.kind === SyntaxKind.PrivateIdentifier
  const isStatic = (member: Node): boolean => hasModifier(member, SyntaxKind.StaticKeyword)
  const isAccessor = (member: Node): boolean => hasModifier(member, SyntaxKind.AccessorKeyword)
  const isProperty = ({ kind }: Node): boolean => kind === SyntaxKind.PropertyDeclaration
  const hasMember = isOlder ? members.some((member) => !isPrivate(member) && (hasDecorator(member) || atParameter(member))) : isDecorated(node)
  const isDefined = fieldsDefined(options) ?? target >= ES2022
  const written = members.filter(hasCode)
  if (target >= ES2022) return isDefined && !hasMember && written.some((member) => isStatic(member) && isAccessor(member))
  if (hasMember) return written.some((member) => isPrivate(member) || isAccessor(member))
  if (written.some((member) => member.kind === SyntaxKind.ClassStaticBlockDeclaration || (isStatic(member) && isProperty(member)))) return false
  return written.some((member) => {
    const { name, initializer } = member as Node & { readonly name?: Node; readonly initializer?: Node }
    if (isPrivate(member) || !isProperty(member)) return isPrivate(member)
    return name!.kind === SyntaxKind.ComputedPropertyName ? (isDefined || initializer !== undefined) && !isAccessor(member) && !isInline((name as Holder).expression) : isAccessor(member)
  })
}
const hasDecorator = (node: Node): boolean => (node as Node & { readonly modifiers?: readonly Node[] }).modifiers?.some(({ kind }) => kind === SyntaxKind.Decorator) === true
/** A computed name that the compiler writes twice without a variable. */
function isInline(name: Node): boolean {
  const { node, isInParentheses } = withoutTypes(name)
  return !isInParentheses && INLINE.has(node.kind)
}
const INLINE: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.StringLiteral, SyntaxKind.NumericLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.NullKeyword])

/** A class that is no declaration in the source and stands first in a statement of the JavaScript, where the compiler sets no parentheses. */
function isClassFirst(node: Node): boolean {
  if (node.kind !== SyntaxKind.ClassExpression) return false
  let at = node
  for (; at.parent.kind !== SyntaxKind.ExpressionStatement; at = at.parent) {
    if (isWrapper(at.parent)) {
      if (staysInJavaScript(at.parent)) return false
    } else if (!standsFirst(at, at.parent)) return false
  }
  return true
}

/** ECMA-262 §13.15.1 and §13.15.5.1: whether JavaScript writes to `written`, which is a pattern only where `takesPattern`. */
function isTarget(written: Node, takesPattern: boolean): boolean {
  const { node, isInParentheses } = withoutTypes(written)
  switch (node.kind) {
    case SyntaxKind.Identifier:
      return !OF_STRICT_CODE.has(textOf(node)!)
    case SyntaxKind.PropertyAccessExpression:
    case SyntaxKind.ElementAccessExpression:
      return !isInOptionalChain(node)
    case SyntaxKind.ArrayLiteralExpression:
      return takesPattern && !isInParentheses && isRestLast(node) && (node as ArrayLike).elements.every(isElementTarget)
    case SyntaxKind.ObjectLiteralExpression:
      return takesPattern && !isInParentheses && isRestLast(node) && (node as ObjectLike).properties.every(isPropertyTarget)
    default:
      return false
  }
}

const isElementTarget = (node: Node): boolean =>
  node.kind === SyntaxKind.OmittedExpression || isTarget(node.kind === SyntaxKind.SpreadElement ? (node as Holder).expression : withoutDefault(node), true)

function isPropertyTarget(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.PropertyAssignment:
      return isTarget(withoutDefault((node as Node & { readonly initializer: Node }).initializer), true)
    case SyntaxKind.ShorthandPropertyAssignment:
      return isTarget((node as Node & { readonly name: Node }).name, false)
    case SyntaxKind.SpreadAssignment:
      return isTarget((node as Holder).expression, false)
    default:
      return false
  }
}

type Binary = Node & { readonly left: Node; readonly operatorToken: Node }
/** `x` of `x = 1` in a pattern. */
const withoutDefault = (node: Node): Node => (node.kind === SyntaxKind.BinaryExpression && (node as Binary).operatorToken.kind === SyntaxKind.EqualsToken ? (node as Binary).left : node)

function isInOptionalChain(link: Node): boolean {
  for (let at = link; CHAIN.has(at.kind); at = (at as Holder).expression) if ((at as Node & { readonly questionDotToken?: Node }).questionDotToken !== undefined) return true
  return false
}
const CHAIN: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression, SyntaxKind.CallExpression, SyntaxKind.NonNullExpression])

/** Node reads a write to a call, as browsers do, and throws when it runs: not in a pattern, and not with `&&=`, `||=` and `??=`. */
function isCall(written: Node): boolean {
  const { node } = withoutTypes(written)
  return node.kind === SyntaxKind.CallExpression && !isInOptionalChain(node) && !NOT_CALLED.has((node as Holder).expression.kind)
}
const NOT_CALLED: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportKeyword, SyntaxKind.SuperKeyword])
const LOGICAL: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.BarBarEqualsToken, SyntaxKind.QuestionQuestionEqualsToken])

/** The operators that write, and the two words in the head of a loop. */
const WRITES = /(?<![=!<>])=(?![=>])|(?:<<|>>)=|\+\+|--|\b(?:of|in)\b/

function isBadWrite(node: Node): boolean {
  switch (node.kind) {
    case SyntaxKind.BinaryExpression: {
      const { left, operatorToken: { kind } } = node as Binary
      return isAssignment(kind) && !isTarget(left, kind === SyntaxKind.EqualsToken) && (LOGICAL.has(kind) || !isCall(left))
    }
    case SyntaxKind.PrefixUnaryExpression:
    case SyntaxKind.PostfixUnaryExpression: {
      const { operator, operand } = node as Node & { readonly operator: SyntaxKind; readonly operand: Node }
      return (operator === SyntaxKind.PlusPlusToken || operator === SyntaxKind.MinusMinusToken) && !isTarget(operand, false) && !isCall(operand)
    }
    case SyntaxKind.ForInStatement:
    case SyntaxKind.ForOfStatement: {
      const { initializer } = node as Node & { readonly initializer: Node }
      return initializer.kind !== SyntaxKind.VariableDeclarationList && !isTarget(initializer, true) && !isCall(initializer)
    }
    default:
      return false
  }
}

/** What Node gives to the function that it makes of a CommonJS file. */
const OF_WRAPPER: ReadonlySet<string> = new Set(["exports", "require", "module", "__filename", "__dirname"])

/** A declaration that gives one of these names to something in the function of the file itself. The compiler writes an import as a member of what `require` gives, or as
 * a `const`: then Node itself says that it does not read the file. */
function takesNameOfWrapper(node: Node): boolean {
  if (IMPORTS.includes(node.kind) || node.kind === SyntaxKind.ImportEqualsDeclaration || !OF_WRAPPER.has(boundName(node) ?? "")) return false
  let whole = node
  while (whole.kind === SyntaxKind.BindingElement) whole = whole.parent.parent
  if (whole.kind !== SyntaxKind.VariableDeclaration) return whole.parent.kind === SyntaxKind.SourceFile
  if (whole.parent.kind !== SyntaxKind.VariableDeclarationList) return false
  if (bindingKind(whole.parent) !== "var") return whole.parent.parent.kind === SyntaxKind.VariableStatement && whole.parent.parent.parent.kind === SyntaxKind.SourceFile
  let at = whole.parent
  while (!isFunctionLike(at) && at.kind !== SyntaxKind.ModuleBlock && at.kind !== SyntaxKind.SourceFile) at = at.parent
  return at.kind === SyntaxKind.SourceFile
}

const FORMS: readonly Form[] = [
  {
    what: "a declaration at the top of a CommonJS file with a name that the wrapper of Node gives to every one: `exports`, `require`, `module`, `__filename` or `__dirname`",
    hint: "Give it another name. Where the one of Node is meant, write `declare` before it.",
    text: /\b(?:exports|require|module|__filename|__dirname)\b|\\u/,
    is: (node, { isEsModule }) => !isEsModule && takesNameOfWrapper(node),
    stays: always,
    isOther: true,
  },
  {
    what: "a deferred import",
    hint: "Leave `defer` out.",
    text: /\bdefer\b/,
    is: (node) => phaseOf(node) === SyntaxKind.DeferKeyword || isMetaProperty(node, "defer"),
    stays: always,
  },
  {
    what: "a decorator",
    hint: LOWER_TARGET,
    text: /@/,
    // The compiler drops one that stands where none may (TS1206).
    is: (node) => node.kind === SyntaxKind.Decorator && DECORATED.has(node.parent.kind),
    stays: (options) => isNewest(options) && options.experimentalDecorators !== true && fieldsDefined(options) !== false,
  },
  {
    what: "an accessor field",
    hint: LOWER_TARGET,
    text: /\baccessor\b/,
    is: (node) => node.kind === SyntaxKind.PropertyDeclaration && hasModifier(node, SyntaxKind.AccessorKeyword) && !hasModifier(node, SyntaxKind.AbstractKeyword),
    stays: isNewest,
  },
  {
    what: "the name `await` in a module",
    hint: "Give it another name.",
    text: /\bawait\b|\\u/,
    is: (node, { isEsModule }) => isEsModule && (boundName(node) === "await" || (node.kind === SyntaxKind.LabeledStatement && textOf((node as Node & { readonly label: Node }).label) === "await")),
    stays: always,
  },
  {
    what: "a class, an enum, a namespace or an import with the name `eval` or `arguments`",
    hint: "Give it another name.",
    text: /\b(?:eval|arguments)\b|\\u/,
    is: (node, file) => {
      if (!OF_STRICT_CODE.has(boundName(node)!)) return false
      if (OBJECTS.includes(node.kind) && (node.kind !== SyntaxKind.ImportEqualsDeclaration || hasModifier(node, SyntaxKind.ExportKeyword))) return true
      // CommonJS has a constant for `* as` alone.
      const isKept = IMPORTS.includes(node.kind) ? file.isEsModule || node.kind === SyntaxKind.NamespaceImport : node.kind === SyntaxKind.ImportEqualsDeclaration
      return isKept && (file.keepsImports || isUsed(boundName(node)!, node.getSourceFile()))
    },
    stays: always,
  },
  {
    what: "a write to what JavaScript cannot write to",
    hint: "Write to a variable, to a member without `?.`, or to a pattern without parentheses. `eval` and `arguments` are no variables.",
    text: WRITES,
    is: isBadWrite,
    stays: always,
  },
  {
    what: "a second sign under an assertion, which becomes `--` or `++`",
    hint: "Leave the assertion out, or give the value a name first.",
    text: /[-+]\s*[(</]/,
    is: (node, _, options) => isSignBeforeSign(node, options),
    stays: always,
    isOther: true,
  },
  {
    what: "a comment of several lines under an assertion behind `return`, `yield`, `throw` or `=>`, which can then end before the value",
    hint: "Put the comment above the statement, or write it with `//`.",
    text: /\b(?:return|yield|throw|await)\b|=>/,
    is: (node, _, options) => {
      const value = behindAWordOfTheLine(node, options)
      return value !== undefined && startsOnNextLine(value)
    },
    stays: ({ removeComments }) => removeComments !== true,
    isOther: true,
  },
  {
    what: "a comment on a line of its own behind `=>`, `await`, `delete` or `class`, where the compiler writes a `return` or a `yield` that ends before the value",
    hint: "Put the comment above the statement, or give the function braces and a `return`.",
    text: /(?:=>|\b(?:await|delete)\b)(?:[^\S\n\r\u2028\u2029]|\/\*[^]*?\*\/|\/\/.*)*[\n\r\u2028\u2029]\s*\/[/*]|\baccessor\b/,
    is: (node, _, options) => isPushedToTheNextLine(node, options),
    stays: ({ removeComments }) => removeComments !== true,
    isOther: true,
  },
  {
    what: "an `await` in the computed name of a method, or for a target below es2017 in what a class outside of a function extends",
    hint: "Give the value a name in a statement of its own before, in an async function.",
    text: /\bawait\b/,
    is: (node, _, options) => isAwaitOfName(node, options),
    stays: always,
    isOther: true,
  },
  {
    what: "a comment of several lines under an assertion before `++` or `--`, which then stand on a line of their own",
    hint: "Leave the assertion out, or put the comment above the statement.",
    text: /\+\+|--/,
    is: (node) => node.kind === SyntaxKind.PostfixUnaryExpression && endsOnLineBefore((node as Node & { readonly operand: Node }).operand),
    stays: ({ removeComments }) => removeComments !== true,
    isOther: true,
  },
  {
    what: "an `in` under an assertion in the first part of a `for`",
    hint: "Give the value a name above the loop.",
    text: /\bin\b/,
    is: (node, _, options) => isBareIn(node, options),
    stays: always,
  },
  {
    what: "a text \"use strict\" under an assertion, which becomes a directive, in a function with a default value, a pattern or a rest among its parameters",
    hint: "Leave the statement out.",
    text: /use strict/,
    is: isStrictOfManyForms,
    stays: always,
  },
  {
    what: "the name `async` between `for (` and `of`",
    hint: "Give the variable another name.",
    text: /\basync\b/,
    is: isAsyncOf,
    stays: always,
  },
  {
    what: "`arguments` in a field or a static block of a class",
    hint: "Read it in the constructor.",
    text: /\barguments\b|\\u/,
    is: (node, _, options) => isArgumentsOfClass(node, options),
    // For a lower target the compiler moves both into functions.
    stays: ({ target = Infinity }) => target >= ES2022,
  },
  {
    what: "an `await` or a `yield` in a class with a decorator, in an enum or in a namespace, which the compiler puts into a function of its own",
    hint: "Give the value a name in a statement of its own before.",
    text: /\b(?:await|yield)\b/,
    is: (node, _, options) => isInMadeFunction(node, options),
    stays: always,
    isOther: true,
  },
  {
    what: "a default class without a name, for which the compiler uses a name that it does not write",
    hint: "Give the class a name.",
    text: /\bdefault\b[^]*\bclass\b/,
    is: (node, _, options) => isDefaultWithoutName(node, options),
    stays: (options) => !isNewest(options),
  },
  {
    what: "a comma behind the rest of a pattern",
    hint: "Leave the comma out.",
    text: /\.\.\./,
    is: (node) => PATTERNS.has(node.kind) && !isRestLast(node),
    stays: always,
  },
  {
    what: "a `delete` of a variable or of a private field",
    hint: "Delete a member with a public name.",
    text: /\bdelete\b/,
    is: (node) => {
      if (node.kind !== SyntaxKind.DeleteExpression) return false
      const { node: deleted } = withoutTypes((node as Holder).expression)
      return deleted.kind === SyntaxKind.Identifier || (deleted as Node & { readonly name?: Node }).name?.kind === SyntaxKind.PrivateIdentifier
    },
    stays: always,
  },
  {
    what: "a class under an assertion at the start of a statement",
    hint: "Give the class a name in a statement of its own.",
    text: /\bclass\b/,
    is: isClassFirst,
    stays: always,
    isOther: true,
  },
  {
    what: "a name of an export with half a pair of units",
    hint: "Give the export another name.",
    text: /\\u|[\ud800-\udfff]/,
    is: (node) => node.kind === SyntaxKind.StringLiteral && EXPORT_NAMES.has(node.parent.kind) && /\p{Surrogate}/u.test(exactLiteralText(node.getSourceFile(), node)),
    stays: always,
  },
  {
    what: "a private name in a destructuring pattern",
    hint: "Read the field by itself: `const y = o.#x`.",
    text: /#/,
    is: (node) => {
      const { propertyName, name } = node as Node & { readonly propertyName?: Node; readonly name?: Node }
      return (node.kind === SyntaxKind.BindingElement ? propertyName : node.kind === SyntaxKind.PropertyAssignment ? name : undefined)?.kind === SyntaxKind.PrivateIdentifier
    },
    stays: always,
  },
  {
    what: "a function or a class that is the whole body of an `if` or a loop",
    hint: "Put braces around it.",
    text: /\b(?:function|class)\b/,
    is: (node) => (node.kind === SyntaxKind.FunctionDeclaration || node.kind === SyntaxKind.ClassDeclaration) && BODIES.has(node.parent.kind),
    stays: always,
  },
  {
    what: "a `using` declaration",
    hint: LOWER_TARGET,
    text: /\busing\b/,
    is: (node) => node.kind === SyntaxKind.VariableDeclarationList && /using$/i.test(bindingKind(node)),
    stays: isNewest,
    old: true,
  },
  {
    what: "`import.source(…)`",
    hint: "Use an import without a phase.",
    text: /\bsource\b/,
    is: (node) => isMetaProperty(node, "source"),
    stays: always,
    old: true,
  },
  {
    what: "a regular expression with flags for a group, or with one name for two groups",
    hint: "Give the flags to the whole expression, and each group its own name.",
    text: /\(\?/,
    is: (node) => node.kind === SyntaxKind.RegularExpressionLiteral && isNewPattern((node as Node & { readonly text: string }).text),
    stays: always,
    old: true,
  },
]

/** What only a newer Node reads in a pattern: flags that hold for a group, and one name for two groups. */
function isNewPattern(literal: string): boolean {
  const groups = literal.replace(/\\.|\[(?:\\.|[^\]\\])*\]/g, "")
  const names = [...groups.matchAll(/\(\?<([^=!>][^>]*)>/g)].map(([, name]) => name)
  return /\(\?[a-z-]+:/.test(groups) || new Set(names).size < names.length
}

/** The options of a compiler that leaves JavaScript as it stands. */
const AS_IT_STANDS: Options & { readonly useDefineForClassFields: true } = { target: 99, useDefineForClassFields: true, verbatimModuleSyntax: true }
const JSX: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.JsxElement, SyntaxKind.JsxSelfClosingElement, SyntaxKind.JsxFragment])

/** Whether Node can be given this file itself: JavaScript, also where the compiler writes it in another way for a lower target. One with JSX is made by
 * another program each time. */
export const isRunAsWritten = (file: SourceFile): boolean => /\.[cm]?js$/.test(file.fileName) && firstOf(file, /<\/|\/>/, ({ kind }) => JSX.has(kind)) === undefined

/** The first use of each form in `file`, which is no declaration file. `isEsModule` is how Node reads what the compiler makes of it, `asWritten` how it reads
 * the file itself, if it is given it. */
export function unreadSyntax(file: SourceFile, options: object, isEsModule: boolean, asWritten: boolean | undefined): ReadonlyArray<UnreadSyntax> {
  const first = ({ text, is, stays }: Form, given: Options, asModule: boolean): Node | undefined =>
    stays(given) ? firstOf(file, text, (each) => is(each, { isEsModule: asModule, keepsImports: given.verbatimModuleSyntax === true }, given)) : undefined
  return FORMS.flatMap((form) => {
    const { what, hint, old, isOther } = form
    const said = { what, ...(old === undefined ? {} : { old }), ...(isOther === undefined ? {} : { isOther }) }
    const node = first(form, options, isEsModule)
    if (node !== undefined) return [{ node, hint, ...said }]
    const own = asWritten === undefined ? undefined : first(form, AS_IT_STANDS, asWritten)
    return own === undefined ? [] : [{ node: own, hint: hint === LOWER_TARGET ? "Node can be given this JavaScript itself: write it without, or write the file in TypeScript." : hint, ...said }]
  })
}

/** Only the nodes around the text are read, in the order of the source. Each child looks up the first place from its own beginning: a walk over the places would pass over n of
 * them for each of n statements, and the children do not come in order (a `@typedef` inside a class is a statement before it). */
function firstOf(file: SourceFile, text: RegExp, is: (node: Node) => boolean): Node | undefined {
  const places = [...file.text.matchAll(new RegExp(text, "g"))].map(({ index }) => index)
  const holdsOne = ({ pos, end }: Node): boolean => (places[begunBy(places, (place) => place, pos - 1)] ?? Infinity) < end
  const queue: Node[] = places.length === 0 ? [] : [file]
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (isErased(node)) continue
    if (is(node)) return node
    const inside: Node[] = []
    node.forEachChild((child) => {
      if (holdsOne(child)) inside.push(child)
    })
    pushAll(queue, inside.reverse())
  }
  return undefined
}
