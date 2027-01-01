import { pushAll } from "@ts-lean/tsir"

import { fieldsDefined } from "./compiler-options.ts"
import { hasValue } from "./declared-twice.ts"
import { exactLiteralText } from "./literal-text.ts"
import { hasModifier, isFunctionLike, textOf } from "./lower/syntax-shape.ts"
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
}

type Options = { readonly target?: number; readonly experimentalDecorators?: boolean }

interface Form extends Omit<UnreadSyntax, "node"> {
  /** The text that every use of the form holds. */
  readonly text: RegExp
  /** @param isEsModule Node reads the file, or what the compiler makes of it, as an ES module. */
  readonly is: (node: Node, isEsModule: boolean) => boolean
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
    const node = firstOf(file, text, (each) => is(each, isEsModule))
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
