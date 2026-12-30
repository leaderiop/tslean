import type { SourceFile, Node } from "./tsapi.ts"
import { SyntaxKind } from "./tsapi.ts"
import { variablesOf } from "./lower/built-in-source.ts"

/* What a specification comment stands at, by the syntax tree (T-P6-681). The lines of the text do not say it: a comment, the first signature of an
 * overload set or a class can come between a contract and its function, and a contract that nobody reads must not let a call count that it forbids. */

/** What a contract stands at. */
export interface AnnotationPlace {
  /** The name in the TSIR of the function that it is a contract of (`f`, `C.m`, `C.constructor`); none where no function can take it. */
  readonly name: string | undefined
  /** Whether that function has the object of its class as its first parameter in the TSIR. */
  readonly ofObject: boolean
  /** The line on which it begins. */
  readonly line: number
  /** What stands there, for the message that no function took the contract; none where nothing does. */
  readonly what: string | undefined
  /** Where that function begins. */
  readonly range: Range | undefined
  /** When no function takes it: the range in which each function begins that it can be meant for. None where the tree does not show whose it is; then it can be
   * that of each function of the file, so that a form that nobody thought of costs a verdict and gives no false one. */
  readonly meant: Range | undefined
}

interface Range {
  readonly start: number
  readonly end: number
}

const MEMBERS: ReadonlyMap<SyntaxKind, string> = new Map([
  [SyntaxKind.Constructor, "the constructor"], [SyntaxKind.MethodDeclaration, "the method"], [SyntaxKind.GetAccessor, "the accessor"], [SyntaxKind.SetAccessor, "the accessor"],
])

const FUNCTIONS: ReadonlySet<SyntaxKind> = new Set([...MEMBERS.keys(), SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression, SyntaxKind.ArrowFunction])

const CLASSES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.ClassDeclaration, SyntaxKind.ClassExpression])

/** What a declaration that takes no contract is called. */
const OTHERS: ReadonlyMap<SyntaxKind, string> = new Map([
  [SyntaxKind.ClassDeclaration, "the class"], [SyntaxKind.InterfaceDeclaration, "the interface"], [SyntaxKind.TypeAliasDeclaration, "the type"], [SyntaxKind.EnumDeclaration, "the enum"],
  [SyntaxKind.PropertyDeclaration, "the field"], [SyntaxKind.PropertySignature, "the member of a type"], [SyntaxKind.MethodSignature, "the member of a type"],
  [SyntaxKind.PropertyAssignment, "the member of an object literal"],
])

const nameOf = (node: Node): string | undefined => {
  const { name } = node as unknown as { readonly name?: Node }
  const text = (name as unknown as { readonly text?: unknown } | undefined)?.text
  return typeof text === "string" ? text : undefined
}

const isStatic = (node: Node): boolean => (node as unknown as { readonly modifiers?: readonly Node[] }).modifiers?.some((modifier) => modifier.kind === SyntaxKind.StaticKeyword) === true

const bodyOf = (node: Node): Node | undefined => (node as unknown as { readonly body?: Node }).body

const named = (what: string, name: string | undefined): string => (name === undefined ? what : `${what} \`${name}\``)

const isFunction = (node: Node | undefined): boolean => node !== undefined && FUNCTIONS.has(node.kind)

/** Whether `node` declares one name, and its value is a function that is written there. */
const holdsFunction = (node: Node): boolean => {
  const variables = node.kind === SyntaxKind.VariableStatement ? variablesOf(node) : [node]
  return variables.length === 1 && isFunction((variables[0] as unknown as { readonly initializer?: Node }).initializer)
}

const rangeOf = (file: SourceFile, node: Node, last: Node = node): Range => ({ start: node.getStart(file), end: last.end })

/** The statement of the file that holds the last of `holders`, or the member of a class in it: a function that is an expression begins with its declaration. */
const unitOf = (file: SourceFile, holders: readonly Node[]): Range => rangeOf(file, holders.slice(1).find((node) => !CLASSES.has(node.kind)) ?? holders.at(-1)!)

/** The nodes that hold `at`, the file first, and the children of the last one. */
function pathTo(file: SourceFile, at: number): { readonly holders: readonly Node[]; readonly children: readonly Node[] } {
  const holders: Node[] = [file]
  for (;;) {
    const children: Node[] = []
    holders.at(-1)!.forEachChild((child) => void children.push(child))
    const holder = children.find((child) => child.getStart(file) <= at && at < child.end)
    if (holder === undefined) return { holders, children }
    holders.push(holder)
  }
}

/** `node` with the declarations after it that are of one function with it: the other signatures of an overload set, and its implementation. */
function wholeOf(node: Node, siblings: readonly Node[]): Node {
  let last = node
  for (const next of siblings.slice(siblings.indexOf(node) + 1)) {
    if (bodyOf(last) !== undefined || next.kind !== node.kind || nameOf(next) !== nameOf(node)) break
    last = next
  }
  return last
}

/** What stands below a contract that ends at `end`. */
export function placeBelow(file: SourceFile, end: number): AnnotationPlace {
  const { holders, children } = pathTo(file, end)
  const node = children.find((child) => child.getStart(file) >= end)
  const holder = holders.at(-1)!
  // In a function, it is a contract of that one or of one inside it.
  const around = holders.some(isFunction) ? unitOf(file, holders) : undefined
  if (node === undefined || node.kind === SyntaxKind.EndOfFile) return { name: undefined, ofObject: false, line: 0, what: undefined, range: undefined, meant: around }
  const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
  const own = rangeOf(file, node)
  const place = (name: string | undefined, what: string, meant: Range | undefined, ofObject = false): AnnotationPlace => ({ name, ofObject, line, what, range: own, meant: around ?? meant })
  if (node.kind === SyntaxKind.FunctionDeclaration) {
    const name = nameOf(node)
    if (bodyOf(node) !== undefined) return place(name, named("the function", name), own)
    return place(undefined, `a signature without a body, ${named("of the function", name)},`, rangeOf(file, node, wholeOf(node, children)))
  }
  if (node.kind === SyntaxKind.VariableStatement) {
    const name = nameOf(variablesOf(node)[0]!)
    return place(name, named("the variable", name), holdsFunction(node) ? own : undefined)
  }
  const member = MEMBERS.get(node.kind)
  if (member !== undefined && CLASSES.has(holder.kind)) {
    const ofClass = nameOf(holder)
    const key = node.kind === SyntaxKind.Constructor ? "constructor" : nameOf(node)
    const name = ofClass === undefined || key === undefined ? undefined : `${ofClass}.${key}`
    if (bodyOf(node) !== undefined) return place(name, named(member, name ?? key), own, node.kind !== SyntaxKind.Constructor && !isStatic(node))
    // One without any body is written in another class.
    const last = wholeOf(node, children)
    return place(undefined, `a signature without a body, ${named(`of ${member}`, name ?? key)},`, bodyOf(last) === undefined ? undefined : rangeOf(file, node, last))
  }
  if (isFunction(node)) return place(undefined, member === undefined ? "a function without a name of its own" : named(`${member} of an object literal,`, nameOf(node)), unitOf(file, holders))
  let isShown = holdsFunction(node)
  if (CLASSES.has(node.kind)) node.forEachChild((child) => void (isShown ||= MEMBERS.has(child.kind) && bodyOf(child) !== undefined))
  const what = OTHERS.get(node.kind)
  return place(undefined, what === undefined ? "a statement" : named(what, nameOf(node)), isShown ? own : undefined)
}

/** What a contract at `at`, behind code on its line, can be meant for: the function that holds it, or, outside of one, each of the file. */
export function placeBehind(file: SourceFile, at: number): AnnotationPlace {
  const { holders } = pathTo(file, at)
  const line = file.getLineAndCharacterOfPosition(at).line + 1
  return { name: undefined, ofObject: false, line, what: "code", range: undefined, meant: holders.some(isFunction) ? unitOf(file, holders) : undefined }
}
