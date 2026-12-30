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
  /** The functions that it can be meant for, when none takes it: those that begin in this range, or, without one, those that hold it. */
  readonly range: { readonly start: number; readonly end: number } | undefined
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
  if (node === undefined || node.kind === SyntaxKind.EndOfFile) return { name: undefined, ofObject: false, line: 0, what: undefined, range: undefined }
  const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
  const place = (name: string | undefined, what: string, last: Node = node, ofObject = false): AnnotationPlace => ({ name, ofObject, line, what, range: { start: node.getStart(file), end: last.end } })
  if (node.kind === SyntaxKind.FunctionDeclaration) {
    const name = nameOf(node)
    if (bodyOf(node) !== undefined) return place(name, named("the function", name))
    return place(undefined, `a signature without a body, ${named("of the function", name)},`, wholeOf(node, children))
  }
  if (node.kind === SyntaxKind.VariableStatement) {
    const name = nameOf(variablesOf(node)[0]!)
    return place(name, named("the variable", name))
  }
  const member = MEMBERS.get(node.kind)
  if (member !== undefined && CLASSES.has(holder.kind)) {
    const ofClass = nameOf(holder)
    const own = node.kind === SyntaxKind.Constructor ? "constructor" : nameOf(node)
    const name = ofClass === undefined || own === undefined ? undefined : `${ofClass}.${own}`
    if (bodyOf(node) !== undefined) return place(name, named(member, name ?? own), node, node.kind !== SyntaxKind.Constructor && !isStatic(node))
    return place(undefined, `a signature without a body, ${named(`of ${member}`, name ?? own)},`, wholeOf(node, children))
  }
  const what = member === undefined ? OTHERS.get(node.kind) : `${member} of an object literal,`
  return what === undefined ? { name: undefined, ofObject: false, line, what: "a statement", range: undefined } : place(undefined, named(what, nameOf(node)))
}

/** What a contract at `at`, behind code on its line, can be meant for: the function that holds it, or the one that ends on its line, or each of the class. */
export function placeBehind(file: SourceFile, at: number): AnnotationPlace {
  const { holders, children } = pathTo(file, at)
  const { line } = file.getLineAndCharacterOfPosition(at)
  const behind = (range: AnnotationPlace["range"]): AnnotationPlace => ({ name: undefined, ofObject: false, line: line + 1, what: "code", range })
  if (holders.some((node) => FUNCTIONS.has(node.kind))) return behind(undefined)
  const before = children.findLast((child) => child.end <= at)
  const holder = holders.findLast((node) => CLASSES.has(node.kind)) ?? before
  return behind(holder === undefined ? undefined : { start: holder.pos, end: holder.end })
}
