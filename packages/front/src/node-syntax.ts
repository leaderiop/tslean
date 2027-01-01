import { pushAll } from "@ts-lean/tsir"

import { fieldsDefined } from "./compiler-options.ts"
import { hasValue } from "./declared-twice.ts"
import { exactLiteralText } from "./literal-text.ts"
import { hasModifier, isFunctionLike, isWrapper, same, standsFirst, textOf } from "./lower/syntax-shape.ts"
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

type Options = { readonly target?: number; readonly experimentalDecorators?: boolean; readonly removeComments?: boolean }

interface Form extends Omit<UnreadSyntax, "node"> {
  /** The text that every use of the form holds. */
  readonly text: RegExp
  /** @param isEsModule Node reads the file, or what the compiler makes of it, as an ES module. */
  readonly is: (node: Node, isEsModule: boolean, options: Options) => boolean
  /** The compiler leaves the form in the JavaScript. */
  readonly stays: (options: Options) => boolean
}

const IMPORT_OR_EXPORT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ImportClause, SyntaxKind.ImportSpecifier, SyntaxKind.ExportDeclaration, SyntaxKind.ExportSpecifier])

/** Whether nothing of `node` is left when the types are dropped. */
export function isErased(node: Node): boolean {
  // What a class extends is a value, and a type node for the API.
  if ((isTypeNode(node) && node.kind !== SyntaxKind.ExpressionWithTypeArguments) || node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration || hasModifier(node, SyntaxKind.DeclareKeyword)) return true
  if (isFunctionLike(node)) return (node as Node & { readonly body?: Node }).body === undefined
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
const BINDS: ReadonlySet<SyntaxKind> = new Set([
  ...OBJECTS, SyntaxKind.Parameter, SyntaxKind.VariableDeclaration, SyntaxKind.BindingElement, SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression,
])
/** What strict code cannot bind, and the code of a class, of an ES module and of `strict` is strict. */
const OF_STRICT_CODE: ReadonlySet<string> = new Set(["eval", "arguments"])
const EXPORT_NAMES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ExportSpecifier, SyntaxKind.ImportSpecifier, SyntaxKind.NamespaceExport])
const IN_OBJECT: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.VariableStatement, SyntaxKind.ImportEqualsDeclaration])
/** What has one statement for its body. TypeScript reports a declaration after a label itself (TS1344). */
const BODIES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.IfStatement, SyntaxKind.WhileStatement, SyntaxKind.DoStatement, SyntaxKind.ForStatement, SyntaxKind.ForInStatement, SyntaxKind.ForOfStatement,
])

type Holder = Node & { readonly expression: Node }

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
    if (between.replace(/\/\*[^]*?\*\//g, "").includes("//")) return undefined
    comments += between
  }
  return comments
}

/** A comment of several lines that stands first in parentheses which the compiler drops. `return`, `yield` and `throw` take nothing from the line after it. */
function startsOnNextLine(expression: Node): boolean {
  for (let at = expression; ; ) {
    const comments = commentsBefore(at)
    if (comments === undefined) return false
    if (/\/\*(?:(?!\*\/)[^\n\r\u2028\u2029])*[\n\r\u2028\u2029]/.test(comments)) return true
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
  let at = node.parent
  while (!isFunctionLike(at) && at.parent !== undefined) at = at.parent
  return hasModifier(at, SyntaxKind.AsyncKeyword) && (at as Node & { readonly asteriskToken?: Node }).asteriskToken !== undefined
}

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

function isInOptionalChain(link: Node): boolean {
  for (let at = link; CHAIN.has(at.kind); at = (at as Holder).expression) if ((at as Node & { readonly questionDotToken?: Node }).questionDotToken !== undefined) return true
  return false
}
const CHAIN: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PropertyAccessExpression, SyntaxKind.ElementAccessExpression, SyntaxKind.CallExpression, SyntaxKind.NonNullExpression])

const FORMS: readonly Form[] = [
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
    is: (node, isEsModule) => isEsModule && (boundName(node) === "await" || (node.kind === SyntaxKind.LabeledStatement && textOf((node as Node & { readonly label: Node }).label) === "await")),
    stays: always,
  },
  {
    what: "a class, an enum, a namespace or an `import … =` with the name `eval` or `arguments`",
    hint: "Give it another name.",
    text: /\b(?:eval|arguments)\b|\\u/,
    is: (node) => OBJECTS.includes(node.kind) && OF_STRICT_CODE.has(boundName(node)!),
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

/** The first use of each form in `file`, which is no declaration file. */
export function unreadSyntax(file: SourceFile, options: object, isEsModule: boolean): ReadonlyArray<UnreadSyntax> {
  return FORMS.flatMap(({ text, is, stays, ...said }) => {
    if (!stays(options)) return []
    const node = firstOf(file, text, (each) => is(each, isEsModule, options))
    return node === undefined ? [] : [{ node, ...said }]
  })
}

/** Only the nodes around the text are read, in the order of the source. */
function firstOf(file: SourceFile, text: RegExp, is: (node: Node) => boolean): Node | undefined {
  const places = [...file.text.matchAll(new RegExp(text, "g"))].map(({ index }) => index)
  const queue: Node[] = places.length === 0 ? [] : [file]
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (isErased(node)) continue
    if (is(node)) return node
    const inside: Node[] = []
    let next = 0
    node.forEachChild((child) => {
      while (next < places.length && places[next]! < child.pos) next++
      if (next < places.length && places[next]! < child.end) inside.push(child)
    })
    pushAll(queue, inside.reverse())
  }
  return undefined
}
